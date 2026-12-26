"""Parser and integrity validator for Moodle GIFT (.txt) quiz files."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from pathlib import Path
import re


@dataclass(frozen=True)
class QuizOption:
    orden: int
    texto: str
    es_correcta: bool


@dataclass(frozen=True)
class QuizQuestion:
    orden: int
    enunciado: str
    opciones: list[QuizOption]

    def to_dict(self) -> dict[str, object]:
        return asdict(self)


class QuizIntegrityError(ValueError):
    """Raised when a parsed quiz violates domain integrity constraints."""


_GIFT_BLOCK_RE = re.compile(r"(.*?)\{(.*?)\}", re.DOTALL)


def _unescape_gift(text: str) -> str:
    return (
        text.replace(r"\=", "=")
        .replace(r"\~", "~")
        .replace(r"\{", "{")
        .replace(r"\}", "}")
        .replace(r"\:", ":")
        .strip()
    )


def validate_questions(questions: list[QuizQuestion], source_label: str = "<input>") -> None:
    """Validates that every question has text, >= 2 options, and exactly 1 correct answer."""
    if not questions:
        raise QuizIntegrityError(f"{source_label}: no questions detected")

    for question in questions:
        if not question.enunciado.strip():
            raise QuizIntegrityError(
                f"{source_label} Q{question.orden}: empty question prompt"
            )
        if len(question.opciones) < 2:
            raise QuizIntegrityError(
                f"{source_label} Q{question.orden}: expected at least 2 options"
            )
        correct_count = sum(1 for opt in question.opciones if opt.es_correcta)
        if correct_count != 1:
            raise QuizIntegrityError(
                f"{source_label} Q{question.orden}: expected exactly 1 correct option, found {correct_count}"
            )
        for opt in question.opciones:
            if not opt.texto.strip():
                raise QuizIntegrityError(
                    f"{source_label} Q{question.orden} opt {opt.orden}: empty option text"
                )


def parse_gift_text(content: str, source_label: str = "<string>") -> list[QuizQuestion]:
    """Parses raw Moodle GIFT text into validated QuizQuestion objects."""
    # Strip GIFT comment lines starting with //
    cleaned_lines = [
        line for line in content.splitlines() if not line.lstrip().startswith("//")
    ]
    cleaned = "\n".join(cleaned_lines)

    questions: list[QuizQuestion] = []
    for index, match in enumerate(_GIFT_BLOCK_RE.finditer(cleaned), start=1):
        raw_prompt = match.group(1).strip()
        # Strip optional ::Title:: prefix used in GIFT format
        raw_prompt = re.sub(r"^::[^:]+::\s*", "", raw_prompt).strip()
        prompt = _unescape_gift(raw_prompt)
        body = match.group(2)

        options: list[QuizOption] = []
        opt_order = 0
        for raw_line in body.splitlines():
            line = raw_line.strip()
            if not line or line[0] not in ("=", "~"):
                continue
            is_correct = line[0] == "="
            opt_text = _unescape_gift(line[1:])
            opt_order += 1
            options.append(
                QuizOption(orden=opt_order, texto=opt_text, es_correcta=is_correct)
            )

        questions.append(
            QuizQuestion(orden=index, enunciado=prompt, opciones=options)
        )

    validate_questions(questions, source_label=source_label)
    return questions


def parse_gift_file(path: Path) -> list[QuizQuestion]:
    """Reads a UTF-8 GIFT file and returns validated questions."""
    content = path.read_text(encoding="utf-8")
    return parse_gift_text(content, source_label=str(path))
