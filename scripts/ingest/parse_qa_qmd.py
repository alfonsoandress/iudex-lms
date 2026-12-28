"""
Offline parser for IUDEX Quarto Q&A documents (`lib/qa/docs/<vol>/docs/temaXX/src/temaXX_qa.qmd`).

Extracts every question-answer pair preserving the exact section (`apartado`),
subsection breadcrumb (`subapartadoRuta`), and card order from the official PDF,
and generates a deterministic pedagogical hint (`pista`) for each card without
spoiling the full answer. Outputs a private JSON catalog outside git.
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sys
import unicodedata
from typing import Any

from scripts.ingest.export_catalog_map import (
    DEFAULT_VOLUME_MAP,
    natural_sort_key,
    normalize_nfc,
)

VOLUME_TO_BLOQUE: dict[str, str] = {v: k for k, v in DEFAULT_VOLUME_MAP.items()}

STOPWORDS_ES = {
    "el", "la", "los", "las", "un", "una", "unos", "unas", "de", "del", "al",
    "a", "en", "por", "para", "con", "sin", "sobre", "entre", "hasta", "desde",
    "y", "e", "o", "u", "que", "se", "su", "sus", "es", "son", "ser", "esta",
    "está", "están", "como", "más", "menos", "no", "sí", "si", "lo", "le", "les",
    "todo", "toda", "todos", "todas", "cuando", "donde", "mediante", "según",
}


def slugify(value: str) -> str:
    nfd = unicodedata.normalize("NFD", value)
    ascii_only = "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_only.lower()).strip("-")
    return slug[:80] or "item"


def read_balanced_braces(text: str, open_idx: int) -> tuple[str, int]:
    """Reads `{...}` starting at `open_idx`, handling nested braces and escaped braces."""
    if open_idx >= len(text) or text[open_idx] != "{":
        raise ValueError(f"Expected '{{' at index {open_idx}")
    depth = 0
    i = open_idx
    start = open_idx + 1
    while i < len(text):
        ch = text[i]
        if ch == "\\" and i + 1 < len(text):
            i += 2
            continue
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                return text[start:i], i + 1
        i += 1
    raise ValueError(f"Unclosed brace starting at index {open_idx}")


def clean_latex_text(raw: str) -> str:
    """Converts LaTeX inline formatting from Q&A tables into crisp Unicode plain text."""
    s = raw.strip()
    # Replace newline bullets cleanly
    s = re.sub(r"\s*\\newline\s*", "\n", s)
    s = re.sub(r"\\textbullet\\?\s*", "• ", s)
    s = s.replace(r"\textbackslash{}", "\\").replace(r"\textbackslash ", "\\")
    s = s.replace(r"\textasciitilde{}", "~").replace(r"\textasciicircum{}", "^")
    s = s.replace(r"\textless{}", "<").replace(r"\textgreater{}", ">")
    s = s.replace(r"\textbar{}", "|")
    s = s.replace(r"\rightarrow", "→").replace(r"$\rightarrow$", "→")
    s = s.replace(r"\Rightarrow", "⇒").replace(r"$\Rightarrow$", "⇒")
    s = s.replace(r"\times", "×").replace(r"$\times$", "×")
    s = s.replace(r"\leq", "≤").replace(r"$\leq$", "≤")
    s = s.replace(r"\geq", "≥").replace(r"$\geq$", "≥")
    s = s.replace(r"\neq", "≠").replace(r"$\neq$", "≠")

    # Unwrap common formatting commands (supports nested braces via loop)
    cmd_pattern = re.compile(
        r"\\(?:textbf|textit|emph|texttt|textsc|textsf|textrm|underline|mbox)\{"
    )
    while True:
        match = cmd_pattern.search(s)
        if not match:
            break
        inner, end_idx = read_balanced_braces(s, match.end() - 1)
        s = s[: match.start()] + inner + s[end_idx:]

    # Unescape LaTeX special chars
    for esc, char in [
        (r"\%", "%"),
        (r"\&", "&"),
        (r"\#", "#"),
        (r"\_", "_"),
        (r"\$", "$"),
        (r"\{", "{"),
        (r"\}", "}"),
        (r"\ ", " "),
        ("---", "—"),
        ("--", "–"),
        ("~", " "),
    ]:
        s = s.replace(esc, char)

    # Normalize spaces per line while preserving intentional bullet line breaks
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in s.split("\n")]
    cleaned = "\n".join(line for line in lines if line)
    return normalize_nfc(cleaned)


def generate_hint(
    pregunta: str,
    respuesta: str,
    apartado_titulo: str,
    subapartado_ruta: str | None,
) -> str:
    """
    Generates a concise, non-spoiling Active Recall hint for a flashcard.
    Combines structural clues (number of items, legal reference, timeframe/numeric type,
    or initial letters of key terms) with the exact syllabus context.
    """
    context_label = subapartado_ruta or apartado_titulo
    clues: list[str] = []

    # 1. Legal reference clue (only if not already verbatim in the question)
    law_refs = re.findall(
        r"\b(?:arts?\.?\s*\d+(?:\.\d+)?(?:\s*(?:a|al|y|-)\s*\d+(?:\.\d+)?)?|"
        r"(?:L\.?O\.?|R\.?D\.?L\.?|R\.?D\.?-?ley|Ley|R\.?D\.?)\s*\d+/\d{4}|"
        r"Título\s+[IVXLC]+|Capítulo\s+[IVXLC\dºª]+)\b",
        respuesta,
        flags=re.IGNORECASE,
    )
    unseen_refs = [
        ref.strip()
        for ref in law_refs
        if ref.strip().lower() not in pregunta.lower()
    ]
    if unseen_refs:
        clues.append(f"Referencia normativa clave: {unseen_refs[0]}")

    # 2. Multi-bullet structure clue
    bullet_lines = [
        line.lstrip("•").strip()
        for line in respuesta.split("\n")
        if line.strip().startswith("•")
    ]
    if len(bullet_lines) >= 2:
        initials = ", ".join(
            f"«{line[0].upper()}...»" for line in bullet_lines[:4] if line
        )
        extra = " (y más)" if len(bullet_lines) > 4 else ""
        clues.append(
            f"Enumera {len(bullet_lines)} elementos clave; iniciales: {initials}{extra}"
        )
    else:
        flat = respuesta.replace("\n", " ").strip()
        # 3. Binary Yes/No clue
        if re.match(r"^(Sí|No)\b", flat, flags=re.IGNORECASE):
            if len(flat) <= 16:
                clues.append(
                    f"Respuesta afirmativa/negativa directa dentro de «{context_label}»"
                )
            else:
                # Hint about the nuance after Sí/No without giving the Sí/No away
                words = [
                    w
                    for w in re.findall(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]+", flat)[1:]
                    if w.lower() not in STOPWORDS_ES and len(w) > 2
                ]
                if words:
                    clues.append(
                        f"Piensa en si procede y su matiz (clave: «{words[0][:3]}...»)"
                    )
        # 4. Pure numeric / deadline / shortcut clue
        elif re.search(
            r"\b\d+(?:\.\d+)?\s*(?:días?|mes(?:es)?|años?|horas?|minutos?|%|euros?|€|firmas|miembros|magistrados|diputados|senadores)\b",
            flat,
            flags=re.IGNORECASE,
        ):
            unit_match = re.search(
                r"\b\d+(?:\.\d+)?\s*(días?(?:\s+(?:hábiles|naturales))?|mes(?:es)?|años?|horas?|minutos?|%|euros?|€|firmas|miembros|magistrados|diputados|senadores)\b",
                flat,
                flags=re.IGNORECASE,
            )
            unit = unit_match.group(1) if unit_match else "cifra"
            clues.append(f"Recuerda el plazo o magnitud exacta (en {unit})")
        # 5. Keyboard shortcut clue (Volumen III Informática)
        elif re.search(r"\b(?:Ctrl|Alt|Mayús|Shift|Windows|F\d{1,2})\s*\+", flat, flags=re.IGNORECASE):
            clues.append("Atajo de teclado combinado (piensa en las teclas modificadoras + tecla principal)")
        else:
            # Extract up to 3 salient non-stopword initials as retrieval cue
            tokens = [
                w
                for w in re.findall(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+", flat)
                if w.lower() not in STOPWORDS_ES and len(w) >= 3
            ]
            if len(tokens) >= 2:
                preview = " · ".join(f"{t[0].upper()}{'_' * min(max(len(t) - 1, 2), 5)}" for t in tokens[:3])
                clues.append(f"Términos clave: {preview}")
            elif len(tokens) == 1:
                t = tokens[0]
                clues.append(f"Empieza por «{t[:2]}...» ({len(t)} letras)")

    if not clues:
        clues.append(f"Relacionado con «{context_label}»")
    elif not any(context_label.lower() in c.lower() for c in clues):
        clues.append(f"Ubicación: {context_label}")

    return normalize_nfc(" · ".join(clues))


def parse_qa_qmd_file(
    qmd_path: Path,
    bloque: str,
    tema_num: int,
    fallback_title: str | None = None,
) -> dict[str, Any]:
    """Parses a single `temaXX_qa.qmd` file into a structured deck with cards & apartados."""
    content = qmd_path.read_text(encoding="utf-8")

    # Extract YAML title
    title_match = re.search(r'^title:\s*"([^"]+)"', content, flags=re.MULTILINE)
    topic_title = normalize_nfc(title_match.group(1).strip()) if title_match else (fallback_title or f"Tema {tema_num}")

    # Isolate LaTeX body inside ```{=latex} ... ``` if present
    latex_match = re.search(r"```\{=latex\}\s*(.*?)\s*```", content, flags=re.DOTALL)
    body = latex_match.group(1) if latex_match else content

    # Walk tokens in exact document order: headings and \qaa/\qab rows
    token_re = re.compile(
        r"\\(section|subsection|subsubsection|paragraph|subparagraph|qaa|qab)\{"
    )

    sec_num = 0
    sub_num = 0
    subsub_num = 0
    para_num = 0
    subpara_num = 0

    current_apartado_title = ""
    current_sub_path: str | None = None

    cards: list[dict[str, Any]] = []
    apartados_map: dict[int, str] = {}

    pos = 0
    while pos < len(body):
        m = token_re.search(body, pos)
        if not m:
            break
        cmd = m.group(1)
        arg1_raw, next_pos = read_balanced_braces(body, m.end() - 1)

        if cmd == "section":
            sec_num += 1
            sub_num = 0
            subsub_num = 0
            para_num = 0
            subpara_num = 0
            current_apartado_title = clean_latex_text(arg1_raw)
            apartados_map[sec_num] = current_apartado_title
            current_sub_path = None
            pos = next_pos
        elif cmd == "subsection":
            sub_num += 1
            subsub_num = 0
            para_num = 0
            subpara_num = 0
            title = clean_latex_text(arg1_raw)
            current_sub_path = f"{sec_num}.{sub_num} {title}"
            pos = next_pos
        elif cmd == "subsubsection":
            subsub_num += 1
            para_num = 0
            subpara_num = 0
            title = clean_latex_text(arg1_raw)
            current_sub_path = f"{sec_num}.{sub_num}.{subsub_num} {title}"
            pos = next_pos
        elif cmd == "paragraph":
            para_num += 1
            subpara_num = 0
            title = clean_latex_text(arg1_raw)
            current_sub_path = f"{sec_num}.{sub_num}.{subsub_num}.{para_num} {title}"
            pos = next_pos
        elif cmd == "subparagraph":
            subpara_num += 1
            title = clean_latex_text(arg1_raw)
            current_sub_path = (
                f"{sec_num}.{sub_num}.{subsub_num}.{para_num}.{subpara_num} {title}"
            )
            pos = next_pos
        elif cmd in ("qaa", "qab"):
            # Skip any whitespace between first and second brace group
            while next_pos < len(body) and body[next_pos].isspace():
                next_pos += 1
            arg2_raw, after_arg2 = read_balanced_braces(body, next_pos)
            pregunta = clean_latex_text(arg1_raw)
            respuesta = clean_latex_text(arg2_raw)
            ap_num = sec_num if sec_num > 0 else 1
            ap_title = current_apartado_title or f"Apartado {ap_num}"
            apartados_map.setdefault(ap_num, ap_title)
            pista = generate_hint(pregunta, respuesta, ap_title, current_sub_path)
            cards.append(
                {
                    "orden": len(cards) + 1,
                    "apartadoNumero": ap_num,
                    "apartadoTitulo": ap_title,
                    "subapartadoRuta": current_sub_path,
                    "pregunta": pregunta,
                    "respuesta": respuesta,
                    "pista": pista,
                }
            )
            pos = after_arg2
        else:
            pos = next_pos

    slug = f"{slugify(bloque)}-tema-{tema_num:02d}"
    titulo_visible = normalize_nfc(f"Tarjetas dinámicas - Tema {tema_num}. {topic_title}")

    return {
        "slug": slug,
        "bloque": normalize_nfc(bloque),
        "tema": f"Tema {tema_num}",
        "numeroTema": tema_num,
        "subtema": "Tarjetas dinámicas",
        "tituloVisible": titulo_visible,
        "apartados": [
            {"numero": num, "titulo": apartados_map[num]}
            for num in sorted(apartados_map)
        ],
        "totalTarjetas": len(cards),
        "tarjetas": cards,
    }


def parse_qa_directory(qa_root: Path) -> dict[str, Any]:
    """Scans `lib/qa/docs/<vol>/docs/temaXX/src/temaXX_qa.qmd` and builds the full catalog."""
    root = qa_root.resolve()
    docs_dir = root / "docs"
    if not docs_dir.is_dir():
        raise FileNotFoundError(f"Expected docs/ directory under {root}")

    qmd_paths = sorted(
        docs_dir.rglob("tema*_qa.qmd"),
        key=lambda p: [natural_sort_key(part) for part in p.relative_to(root).parts],
    )

    decks: list[dict[str, Any]] = []
    total_cards = 0

    for qmd_path in qmd_paths:
        rel_parts = qmd_path.relative_to(root).parts
        # Expected: docs/<vol>/docs/temaXX/src/temaXX_qa.qmd
        if len(rel_parts) != 6 or rel_parts[0] != "docs" or rel_parts[2] != "docs" or rel_parts[4] != "src":
            continue
        vol_code = rel_parts[1]
        tema_code = rel_parts[3]
        bloque = VOLUME_TO_BLOQUE.get(vol_code)
        tema_match = re.match(r"^tema(\d+)$", tema_code, flags=re.IGNORECASE)
        if not bloque or not tema_match:
            continue
        tema_num = int(tema_match.group(1))
        deck = parse_qa_qmd_file(qmd_path, bloque, tema_num)
        decks.append(deck)
        total_cards += deck["totalTarjetas"]

    decks.sort(
        key=lambda d: (
            natural_sort_key(str(d["bloque"])),
            int(d["numeroTema"]),
        )
    )

    return {
        "version": 1,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "totalDecks": len(decks),
        "totalCards": total_cards,
        "decks": decks,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Parse canonical lib/qa Quarto files into flashcards-catalog.json."
    )
    parser.add_argument("--qa-dir", required=True, help="Path to canonical lib/qa directory")
    parser.add_argument("--out", required=True, help="Output path for flashcards-catalog.json")
    args = parser.parse_args(argv)

    catalog = parse_qa_directory(Path(args.qa_dir))
    out_path = Path(args.out).resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(
        json.dumps(catalog, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(
        f"[parse-qa-qmd] OK: {catalog['totalDecks']} decks, {catalog['totalCards']} cards -> {out_path}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
