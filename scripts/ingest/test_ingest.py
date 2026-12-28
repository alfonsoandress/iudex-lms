"""Unit tests for the offline Python ingestion CLI using synthetic fixtures."""

from __future__ import annotations

from pathlib import Path
import tempfile
import unittest

from scripts.ingest.caso_practico_parser import parse_caso_practico_text
from scripts.ingest.export_catalog_map import build_catalog_map
from scripts.ingest.gift_parser import QuizIntegrityError, parse_gift_text
from scripts.ingest.parse_qmd_tests import parse_tests_directory
from scripts.ingest.parse_qa_qmd import parse_qa_directory, parse_qa_qmd_file
from scripts.ingest.register_study_assets import merge_study_assets_into_catalog
from scripts.ingest.media_manifest import (
    build_ffmpeg_hls_command,
    build_media_manifest,
    build_rsync_command,
)


class GiftParserTests(unittest.TestCase):
    def test_parses_valid_gift_questions_with_utf8(self) -> None:
        sample = """
        // Comentario ignorado
        ¿En qué año se aprobó la Constitución Española? {
          ~1975
          =1978
          ~1982
          ~1985
        }

        ::Q2:: La forma política del Estado español es: {
          =La Monarquía parlamentaria
          ~La República federal
        }
        """
        questions = parse_gift_text(sample)
        self.assertEqual(len(questions), 2)
        self.assertEqual(questions[0].orden, 1)
        self.assertEqual(
            [o.texto for o in questions[0].opciones if o.es_correcta], ["1978"]
        )
        self.assertEqual(
            questions[1].enunciado, "La forma política del Estado español es:"
        )

    def test_rejects_question_with_multiple_correct_answers(self) -> None:
        bad = """
        Pregunta inválida {
          =Opción A
          =Opción B
        }
        """
        with self.assertRaises(QuizIntegrityError):
            parse_gift_text(bad)

    def test_rejects_question_with_zero_correct_answers(self) -> None:
        bad = """
        Pregunta sin solución {
          ~Opción A
          ~Opción B
        }
        """
        with self.assertRaises(QuizIntegrityError):
            parse_gift_text(bad)


class CasoPracticoParserTests(unittest.TestCase):
    def test_extracts_shared_scenario_and_highlighted_answer(self) -> None:
        sample_qmd = r"""---
title: "Caso Práctico 1"
subtitle: "Juicio Verbal"
---
# Enunciado
El demandante reclama \textbf{3.500 euros} ante el Juzgado de Primera Instancia.

# Preguntas
\begin{enumerate}
\item \begin{minipage}{\linewidth}
\textbf{¿Es preceptiva la intervención de abogado?}
\begin{enumerate}
  \item \hl{Sí, por superar 2.000 euros.}
  \item No, nunca en juicio verbal.
\end{enumerate}
\end{minipage}
\end{enumerate}
"""
        caso = parse_caso_practico_text(sample_qmd)
        self.assertEqual(caso.titulo, "Caso Práctico 1")
        self.assertEqual(caso.subtitulo, "Juicio Verbal")
        self.assertIn("3.500 euros", caso.enunciado_compartido)
        self.assertEqual(len(caso.preguntas), 1)
        correct = [o for o in caso.preguntas[0].opciones if o.es_correcta]
        self.assertEqual(len(correct), 1)
        self.assertIn("2.000 euros", correct[0].texto)


class MediaManifestTests(unittest.TestCase):
    def test_maps_canonical_keys_without_duplicating_shared_folder(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            pdf_path = (
                root
                / "Organización Judicial"
                / "Tema 1"
                / "Tema 1 - Apartado 1. La Constitución Española.pdf"
            )
            mp4_path = (
                root
                / "Organización Judicial"
                / "Tema 1"
                / "Vídeo 1 - Título Preliminar.mp4"
            )
            pdf_path.parent.mkdir(parents=True, exist_ok=True)
            pdf_path.write_bytes(b"%PDF-1.4 demo content")
            mp4_path.write_bytes(b"fake-mp4-bytes")

            manifest = build_media_manifest(root)
            self.assertEqual(len(manifest), 2)

            pdf_entry = next(e for e in manifest if e.tipo == "pdf")
            self.assertEqual(
                pdf_entry.clave_almacenamiento,
                "organizacion-judicial/tema-1/tema-1-apartado-1-la-constitucion-espanola.pdf",
            )
            self.assertEqual(
                pdf_entry.titulo_visible,
                "Tema 1 - Apartado 1. La Constitución Española",
            )
            self.assertEqual(
                pdf_entry.nombre_descarga,
                "Tema 1 - Apartado 1. La Constitucion Espanola.pdf",
            )
            self.assertEqual(len(pdf_entry.sha256), 64)

            video_entry = next(e for e in manifest if e.tipo == "video_hls")
            self.assertTrue(video_entry.clave_almacenamiento.endswith("/index.m3u8"))

    def test_builds_hls_and_rsync_commands(self) -> None:
        cmd = build_ffmpeg_hls_command(Path("/tmp/in.mp4"), Path("/tmp/hls"))
        self.assertEqual(cmd[0], "ffmpeg")
        self.assertIn("-hls_playlist_type", cmd)
        self.assertTrue(cmd[-1].endswith("index.m3u8"))

        sync_cmd = build_rsync_command(Path("/tmp/media"), "user@ubuntu:/data/media/")
        self.assertEqual(sync_cmd[:3], ["rsync", "-avz", "--delete"])

    def test_exports_bijective_catalog_map_between_shared_and_lib(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            lib_dir = root / "lib"
            shared_dir = root / "shared"

            # Synthetic canonical files inside lib/
            lib_pdf = (
                lib_dir
                / "base/docs/volumenI/docs/tema01/docs/apartado01/tema01_apartado01.pdf"
            )
            lib_case = lib_dir / "tasks/practicos/docs/caso01/src/caso01_tasks.pdf"
            lib_mp4 = lib_dir / "video/volumenI/tema01/video01/tema01_video01.mp4"
            for p, content in [
                (lib_pdf, b"%PDF-1.7 canonical tema1"),
                (lib_case, b"%PDF-1.7 canonical caso1"),
                (lib_mp4, b"synthetic-mp4-video-stream"),
            ]:
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_bytes(content)

            # Matching human-readable files inside shared/
            s_pdf = (
                shared_dir
                / "Organización Judicial/Tema 1/Temario/Tema 1 - Apartado 1. Demo.pdf"
            )
            s_case = shared_dir / "Casos Prácticos/Tests/Caso Práctico 1.pdf"
            s_mp4 = shared_dir / "Organización Judicial/Tema 1/Vídeos/Vídeo 1. Demo.mp4"
            for p, content in [
                (s_pdf, b"%PDF-1.7 shared copy"),
                (s_case, b"%PDF-1.7 shared caso"),
                (s_mp4, b"synthetic-mp4-video-stream"),
            ]:
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_bytes(content)

            manifest = build_catalog_map(lib_dir, shared_dir)
            self.assertEqual(manifest["totalEntries"], 3)
            by_key = {e["canonicalKey"]: e for e in manifest["entries"]}
            self.assertEqual(
                by_key[
                    "base/docs/volumenI/docs/tema01/docs/apartado01/tema01_apartado01.pdf"
                ]["tituloVisible"],
                "Tema 1 - Apartado 1. Demo",
            )
            self.assertEqual(
                by_key["tasks/practicos/docs/caso01/src/caso01_tasks.pdf"]["subtema"],
                "Documentos",
            )
            self.assertEqual(
                by_key["video/volumenI/tema01/video01/tema01_video01.mp4"]["tipo"],
                "video_hls",
            )

    def test_parses_qmd_tema_and_caso_practico_directories(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tests_dir = Path(tmp)
            tema_qmd = (
                tests_dir
                / "teoricos/docs/volumenI/docs/tema01/src/tema01_tests.qmd"
            )
            tema_qmd.parent.mkdir(parents=True, exist_ok=True)
            tema_qmd.write_text(
                r"""---
title: "Tema 1"
---
# Test 1 - Apartado 1. Demo
\begin{enumerate}
\item \begin{minipage}[t]{\linewidth}
\textbf{¿Porcentaje aplicable: 25\%?}
\begin{enumerate}
  \item Incorrecta
  \item \hl{Correcta con \textbf{énfasis}}
\end{enumerate}
\end{minipage}
\end{enumerate}
""",
                encoding="utf-8",
            )

            caso_qmd = tests_dir / "practicos/docs/caso01/src/caso01_tests.qmd"
            caso_qmd.parent.mkdir(parents=True, exist_ok=True)
            caso_qmd.write_text(
                r"""---
title: "Civil Demo"
---
# Enunciado
Hechos probados:
\begin{itemize}
  \item Primer punto
  \item Segundo punto
\end{itemize}
# Preguntas
\begin{enumerate}
\item \begin{minipage}[t]{\linewidth}
\textbf{¿Qué procede?}
\begin{enumerate}
  \item \hl{Admitir a trámite}
  \item Inadmitir
\end{enumerate}
\end{minipage}
\end{enumerate}
""",
                encoding="utf-8",
            )

            catalog = parse_tests_directory(tests_dir)
            self.assertEqual(catalog["totalEvaluations"], 2)
            self.assertEqual(catalog["totalQuestions"], 2)
            self.assertEqual(catalog["warningsCount"], 0)
            by_slug = {e["slug"]: e for e in catalog["evaluations"]}
            tema_ev = by_slug["organizacion-judicial-tema-01-test-1-apartado-1-demo"]
            self.assertEqual(tema_ev["subtema"], "Formularios")
            self.assertEqual(tema_ev["preguntas"][0]["enunciado"], "¿Porcentaje aplicable: 25%?")
            self.assertEqual(tema_ev["preguntas"][0]["opciones"][1]["texto"], "Correcta con énfasis")

            caso_ev = by_slug["casos-practicos-caso-01"]
            self.assertEqual(caso_ev["tipo"], "caso_practico")
            self.assertIn("• Primer punto", caso_ev["enunciadoCompartido"])

    def test_registers_slides_and_schemas_idempotently(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            lib_dir = Path(tmp) / "lib"
            slide_pdf = lib_dir / "slides/volumenI/tema01/tema01_slides.pdf"
            schema_pdf = lib_dir / "schemas/volumenI/tema01/tema01_schema.pdf"
            for p, payload in [
                (slide_pdf, b"%PDF-1.7 slide demo"),
                (schema_pdf, b"%PDF-1.7 schema demo"),
            ]:
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_bytes(payload)

            initial_catalog = {
                "version": 1,
                "entries": [
                    {
                        "canonicalKey": "base/docs/volumenI/docs/tema01/src/tema01.pdf",
                        "bloque": "Organización Judicial",
                        "tema": "Tema 1",
                        "subtema": "Temario",
                        "tituloVisible": "Tema 1 - Demo Institucional",
                        "nombreDescarga": "Tema 1 - Demo Institucional.pdf",
                        "tipo": "pdf",
                        "sizeBytes": 123,
                        "sha256": "0" * 64,
                    }
                ],
            }

            merged = merge_study_assets_into_catalog(initial_catalog, lib_dir)
            self.assertEqual(merged["totalEntries"], 3)
            by_key = {e["canonicalKey"]: e for e in merged["entries"]}
            self.assertEqual(
                by_key["slides/volumenI/tema01/tema01_slides.pdf"]["tipo"],
                "presentacion",
            )
            self.assertEqual(
                by_key["slides/volumenI/tema01/tema01_slides.pdf"]["subtema"],
                "Presentaciones",
            )
            self.assertEqual(
                by_key["slides/volumenI/tema01/tema01_slides.pdf"]["tituloVisible"],
                "Presentación - Tema 1. Demo Institucional",
            )
            self.assertEqual(
                by_key["schemas/volumenI/tema01/tema01_schema.pdf"]["tipo"],
                "esquema",
            )
            self.assertEqual(
                by_key["schemas/volumenI/tema01/tema01_schema.pdf"]["subtema"],
                "Esquemas y Fichas",
            )

            # Re-running with title override stays idempotent without duplicates
            merged_again = merge_study_assets_into_catalog(
                merged, lib_dir, titles_override={1: "Título Personalizado"}
            )
            self.assertEqual(merged_again["totalEntries"], 3)
            by_key2 = {e["canonicalKey"]: e for e in merged_again["entries"]}
            self.assertEqual(
                by_key2["schemas/volumenI/tema01/tema01_schema.pdf"]["tituloVisible"],
                "Esquema y Ficha - Tema 1. Título Personalizado",
            )

    def test_registers_qa_full_and_apartado_pdfs_ignoring_parent_bundles(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            lib_dir = Path(tmp) / "lib"
            qa_full = lib_dir / "qa/docs/volumenI/docs/tema01/src/tema01_qa.pdf"
            qa_ap1 = (
                lib_dir
                / "qa/docs/volumenI/docs/tema01/docs/apartado01/tema01_apartado01_qa.pdf"
            )
            qa_vol = lib_dir / "qa/docs/volumenI/src/volumenI_qa.pdf"
            qa_cover = lib_dir / "qa/context/src/portada.pdf"
            for p, payload in [
                (qa_full, b"%PDF-1.7 qa full"),
                (qa_ap1, b"%PDF-1.7 qa ap1"),
                (qa_vol, b"%PDF-1.7 qa vol"),
                (qa_cover, b"%PDF-1.7 qa cover"),
            ]:
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_bytes(payload)

            initial_catalog = {
                "version": 1,
                "entries": [
                    {
                        "canonicalKey": "base/docs/volumenI/docs/tema01/src/tema01.pdf",
                        "bloque": "Organización Judicial",
                        "tema": "Tema 1",
                        "subtema": "Temario",
                        "tituloVisible": "Tema 1 - Demo Institucional",
                        "nombreDescarga": "Tema 1 - Demo Institucional.pdf",
                        "tipo": "pdf",
                        "sizeBytes": 123,
                        "sha256": "0" * 64,
                    },
                    {
                        "canonicalKey": "base/docs/volumenI/docs/tema01/docs/apartado01/tema01_apartado01.pdf",
                        "bloque": "Organización Judicial",
                        "tema": "Tema 1",
                        "subtema": "Temario",
                        "tituloVisible": "Tema 1 - Apartado 1. Principios Demo",
                        "nombreDescarga": "Tema 1 - Apartado 1. Principios Demo.pdf",
                        "tipo": "pdf",
                        "sizeBytes": 100,
                        "sha256": "1" * 64,
                    },
                ],
            }

            merged = merge_study_assets_into_catalog(initial_catalog, lib_dir)
            self.assertEqual(merged["totalEntries"], 4)
            by_key = {e["canonicalKey"]: e for e in merged["entries"]}
            self.assertNotIn("qa/docs/volumenI/src/volumenI_qa.pdf", by_key)
            self.assertNotIn("qa/context/src/portada.pdf", by_key)
            self.assertEqual(
                by_key["qa/docs/volumenI/docs/tema01/src/tema01_qa.pdf"]["tipo"],
                "preguntas_respuestas",
            )
            self.assertEqual(
                by_key["qa/docs/volumenI/docs/tema01/src/tema01_qa.pdf"]["tituloVisible"],
                "Preguntas y Respuestas - Tema 1. Demo Institucional",
            )
            self.assertEqual(
                by_key[
                    "qa/docs/volumenI/docs/tema01/docs/apartado01/tema01_apartado01_qa.pdf"
                ]["tituloVisible"],
                "Preguntas y Respuestas - Tema 1 - Apartado 1. Principios Demo",
            )

    def test_parses_qa_qmd_into_structured_flashcards_with_hints(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            qa_root = Path(tmp) / "qa"
            qmd = qa_root / "docs/volumenI/docs/tema01/src/tema01_qa.qmd"
            qmd.parent.mkdir(parents=True, exist_ok=True)
            qmd.write_text(
                r"""---
title: "Constitución Demo"
subtitle: "Tema 1 - Preguntas y Respuestas"
---

```{=latex}
\begin{qablock}
\section{Estructura General}
\subsection{Principios Básicos}
\begin{qatable}
\qaa{¿Cuál es el plazo de sanción real?}{15 días (art. 91 CE).}
\qab{¿Qué valores superiores recoge el art. 1.1?}{\textbullet\ Libertad \newline \textbullet\ Justicia \newline \textbullet\ Igualdad \newline \textbullet\ Pluralismo político.}
\end{qatable}
\end{qablock}

\newpage
\begin{qablock}
\section{La Corona}
\begin{qatable}
\qaa{¿Qué porcentaje mínimo exige la ley?}{El 3\% de votos válidos.}
\end{qatable}
\end{qablock}
```
""",
                encoding="utf-8",
            )

            catalog = parse_qa_directory(qa_root)
            self.assertEqual(catalog["totalDecks"], 1)
            self.assertEqual(catalog["totalCards"], 3)
            deck = catalog["decks"][0]
            self.assertEqual(deck["subtema"], "Tarjetas dinámicas")
            self.assertEqual(len(deck["apartados"]), 2)
            c1, c2, c3 = deck["tarjetas"]
            self.assertEqual(c1["apartadoNumero"], 1)
            self.assertEqual(c1["subapartadoRuta"], "1.1 Principios Básicos")
            self.assertIn("art. 91", c1["pista"].lower())
            self.assertIn("• Libertad", c2["respuesta"])
            self.assertIn("4 elementos", c2["pista"])
            self.assertEqual(c3["apartadoNumero"], 2)
            self.assertEqual(c3["respuesta"], "El 3% de votos válidos.")
            # Direct single-file parser sanity check
            single = parse_qa_qmd_file(qmd, "Organización Judicial", 1)
            self.assertEqual(single["totalTarjetas"], 3)


if __name__ == "__main__":
    unittest.main()
