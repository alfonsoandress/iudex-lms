"""Parser for IUDEX Casos Practicos (.qmd) extracting shared scenario + questions."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from pathlib import Path
import re

from .gift_parser import QuizOption, QuizQuestion, validate_questions


@dataclass(frozen=True)
class CasoPractico:
    titulo: str
    subtitulo: str
    enunciado_compartido: str
    preguntas: list[QuizQuestion]

    def to_dict(self) -> dict[str, object]:
        return asdict(self)


def _clean_latex_inline(text: str) -> str:
    cleaned = re.sub(r"\\textbf\{([^}]*)\}", r"\1", text)
    cleaned = re.sub(r"\\emph\{([^}]*)\}", r"\1", cleaned)
    cleaned = re.sub(r"\\hl\{([^}]*)\}", r"\1", cleaned)
    cleaned = re.sub(r"\\(clearpage|newpage|vspace\{[^}]*\})", "", cleaned)
    return re.sub(r"\n{3,}", "\n\n", cleaned).strip()


def parse_caso_practico_text(content: str, source_label: str = "<string>") -> CasoPractico:
    """Parses a Quarto .qmd Caso Practico into shared scenario text + validated questions."""
    title_match = re.search(r'title:\s*"([^"]+)"', content)
    subtitle_match = re.search(r'subtitle:\s*"([^"]+)"', content)
    titulo = title_match.group(1).strip() if title_match else "Caso Práctico"
    subtitulo = subtitle_match.group(1).strip() if subtitle_match else ""

    # Strip leading YAML frontmatter if present
    body = re.sub(r"^---\s*\n.*?\n---\s*\n", "", content, count=1, flags=re.DOTALL)

    parts = re.split(r"(?m)^#\s*Preguntas\b", body, maxsplit=1, flags=re.IGNORECASE)
    if len(parts) < 2:
        raise ValueError(f"{source_label}: missing '# Preguntas' section")

    raw_enunciado = re.sub(
        r"(?m)^#\s*Enunciado\b", "", parts[0], count=1, flags=re.IGNORECASE
    )
    enunciado_compartido = _clean_latex_inline(raw_enunciado)
    if not enunciado_compartido:
        raise ValueError(f"{source_label}: empty shared scenario (enunciado_compartido)")

    preguntas_section = parts[1]
    blocks = re.findall(
        r"\\begin\{minipage\}.*?\\end\{minipage\}", preguntas_section, flags=re.DOTALL
    )

    questions: list[QuizQuestion] = []
    for index, block in enumerate(blocks, start=1):
        prompt_match = re.search(r"\\textbf\{([^}]+)\}", block)
        if not prompt_match:
            continue
        prompt = prompt_match.group(1).strip()

        raw_items = re.findall(r"\\item\s+([^\n]+)", block)
        options: list[QuizOption] = []
        opt_order = 0
        for raw_opt in raw_items:
            opt_str = raw_opt.strip()
            if "minipage" in opt_str:
                continue
            is_correct = "\\hl{" in opt_str
            clean_opt = _clean_latex_inline(opt_str)
            opt_order += 1
            options.append(
                QuizOption(orden=opt_order, texto=clean_opt, es_correcta=is_correct)
            )

        questions.append(
            QuizQuestion(orden=index, enunciado=prompt, opciones=options)
        )

    validate_questions(questions, source_label=source_label)
    return CasoPractico(
        titulo=titulo,
        subtitulo=subtitulo,
        enunciado_compartido=enunciado_compartido,
        preguntas=questions,
    )


def parse_caso_practico_file(path: Path) -> CasoPractico:
    """Reads a UTF-8 .qmd Caso Practico file and returns a validated CasoPractico."""
    return parse_caso_practico_text(path.read_text(encoding="utf-8"), source_label=str(path))
