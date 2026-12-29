"use client";

import { useState } from "react";
import type {
  CourseBloqueOption,
  EstadoAcceso,
} from "@/lib/admin/students-service";
import type { CuerpoOposicion } from "@/lib/evaluation/scoring";

export interface StudentRowDto {
  autorizacionId: string;
  perfilId: string | null;
  email: string;
  nombre: string;
  dni: string | null;
  rol: "alumno" | "profesor";
  cuerpoOposicion: CuerpoOposicion;
  estado: EstadoAcceso;
  politicaAceptada: boolean;
  enrolledBloqueIds: string[];
}

const CUERPO_OPTIONS: Array<{
  value: CuerpoOposicion;
  label: string;
  summary: string;
}> = [
  {
    value: "auxilio_judicial",
    label: "Auxilio Judicial",
    summary: "Test +0,60/−0,15 · Práctico +1,00/−0,25",
  },
  {
    value: "tramitacion_procesal",
    label: "Tramitación Procesal",
    summary:
      "Test +0,60/−0,15 · Práctico +2,00/−0,50 · Informática +1,00/−0,25",
  },
];

export function StudentsManagerClient({
  initialStudents,
  courses,
}: {
  initialStudents: StudentRowDto[];
  courses: CourseBloqueOption[];
}) {
  const [students, setStudents] = useState<StudentRowDto[]>(initialStudents);
  const [email, setEmail] = useState("");
  const [nombre, setNombre] = useState("");
  const [dni, setDni] = useState("");
  const [cuerpoOposicion, setCuerpoOposicion] =
    useState<CuerpoOposicion>("auxilio_judicial");
  const [busy, setBusy] = useState(false);
  const [savingCoursesId, setSavingCoursesId] = useState<string | null>(null);
  const [savingCuerpoId, setSavingCuerpoId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch("/api/profesor/alumnos", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { alumnos: StudentRowDto[] };
      setStudents(data.alumnos);
    }
  }

  async function handleInvite(event: React.FormEvent) {
    event.preventDefault();
    if (!email.trim() || !nombre.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/profesor/alumnos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          nombre: nombre.trim(),
          dni: dni.trim() || null,
          rol: "alumno",
          cuerpoOposicion,
        }),
      });
      if (!res.ok) {
        setFeedback("No se pudo guardar el alumno. Revisa el correo.");
        return;
      }
      setEmail("");
      setNombre("");
      setDni("");
      setFeedback("Alumno autorizado en lista blanca correctamente.");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function toggleState(student: StudentRowDto) {
    const nextState: EstadoAcceso =
      student.estado === "revocado" ? "activo" : "revocado";
    setBusy(true);
    try {
      const res = await fetch(
        `/api/profesor/alumnos/${encodeURIComponent(student.autorizacionId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ estado: nextState }),
        },
      );
      if (res.ok) {
        await refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function updateStudentCourses(perfilId: string, nextBloqueIds: string[]) {
    setSavingCoursesId(perfilId);
    try {
      const res = await fetch(
        `/api/profesor/alumnos/${encodeURIComponent(perfilId)}/matriculas`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ bloqueIds: nextBloqueIds }),
        },
      );
      if (res.ok) {
        setStudents((prev) =>
          prev.map((s) =>
            s.perfilId === perfilId
              ? { ...s, enrolledBloqueIds: nextBloqueIds }
              : s,
          ),
        );
      }
    } finally {
      setSavingCoursesId(null);
    }
  }

  async function updateStudentCuerpo(
    student: StudentRowDto,
    nextCuerpo: CuerpoOposicion,
  ) {
    if (student.cuerpoOposicion === nextCuerpo) return;
    setSavingCuerpoId(student.autorizacionId);
    try {
      const res = await fetch(
        `/api/profesor/alumnos/${encodeURIComponent(student.autorizacionId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cuerpoOposicion: nextCuerpo }),
        },
      );
      if (res.ok) {
        setStudents((prev) =>
          prev.map((s) =>
            s.autorizacionId === student.autorizacionId
              ? { ...s, cuerpoOposicion: nextCuerpo }
              : s,
          ),
        );
      }
    } finally {
      setSavingCuerpoId(null);
    }
  }

  function toggleCourse(student: StudentRowDto, bloqueId: string) {
    if (!student.perfilId) return;
    const has = student.enrolledBloqueIds.includes(bloqueId);
    const next = has
      ? student.enrolledBloqueIds.filter((id) => id !== bloqueId)
      : [...student.enrolledBloqueIds, bloqueId];
    void updateStudentCourses(student.perfilId, next);
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleInvite}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
      >
        <h2 className="text-sm font-bold text-slate-900">
          Autorizar nuevo alumno en lista blanca
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="correo@gmail.com"
            className="min-h-10 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-iudex-primary"
          />
          <input
            type="text"
            required
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Nombre y apellidos"
            className="min-h-10 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-iudex-primary"
          />
          <input
            type="text"
            value={dni}
            onChange={(e) => setDni(e.target.value)}
            placeholder="DNI (para marcas de agua)"
            className="min-h-10 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-iudex-primary"
          />
          <select
            aria-label="Cuerpo de oposición"
            value={cuerpoOposicion}
            onChange={(e) =>
              setCuerpoOposicion(e.target.value as CuerpoOposicion)
            }
            className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-iudex-primary"
          >
            {CUERPO_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={busy}
            className="min-h-11 cursor-pointer rounded-lg bg-iudex-primary px-4 py-2 text-sm font-semibold text-white hover:bg-iudex-primary-hover disabled:opacity-50 sm:col-span-2 lg:col-span-1 lg:min-h-10"
          >
            {busy ? "Guardando..." : "Añadir alumno"}
          </button>
        </div>
        {feedback ? (
          <p className="mt-3 text-xs font-medium text-emerald-700">{feedback}</p>
        ) : null}
      </form>

      <section
        tabIndex={0}
        role="region"
        aria-label="Listado de alumnos y permisos"
        className="iudex-table-container rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <table className="iudex-responsive-table w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
            <tr>
              <th className="px-4 py-3">Alumno</th>
              <th className="px-4 py-3">Oposición (Baremo)</th>
              <th className="px-4 py-3">Cursos / Carpetas permitidas</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3 text-right">Acceso</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {students.map((s) => {
              const isSaving = savingCoursesId === s.perfilId;
              const isSavingCuerpo = savingCuerpoId === s.autorizacionId;
              const activeRuleSummary =
                CUERPO_OPTIONS.find((opt) => opt.value === s.cuerpoOposicion)
                  ?.summary ?? "";
              return (
                <tr key={s.autorizacionId} className="align-top">
                  <th scope="row" className="px-4 py-4 font-normal">
                    <p className="font-semibold text-slate-900">{s.nombre}</p>
                    <p className="text-xs text-slate-500">{s.email}</p>
                    {s.dni ? (
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                        DNI: {s.dni}
                      </p>
                    ) : null}
                  </th>

                  <td data-label="Oposición (Baremo)" className="px-4 py-4">
                    {s.rol === "profesor" ? (
                      <span className="text-xs font-medium text-slate-500">
                        Perfil docente
                      </span>
                    ) : (
                      <div className="space-y-1.5">
                        <div
                          role="group"
                          aria-label={`Oposición de ${s.nombre}`}
                          className="inline-flex flex-wrap gap-1.5"
                        >
                          {CUERPO_OPTIONS.map((opt) => {
                            const selected = s.cuerpoOposicion === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                disabled={isSavingCuerpo}
                                aria-pressed={selected}
                                onClick={() =>
                                  void updateStudentCuerpo(s, opt.value)
                                }
                                className={`min-h-8 cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 sm:min-h-0 ${
                                  selected
                                    ? "border-iudex-primary bg-iudex-primary text-white"
                                    : "border-slate-300 bg-slate-50 text-slate-600 hover:border-slate-400 hover:text-slate-900"
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {activeRuleSummary}
                        </p>
                      </div>
                    )}
                  </td>

                  <td
                    data-label="Cursos / Carpetas permitidas"
                    className="px-4 py-4"
                  >
                    {s.rol === "profesor" ? (
                      <span className="text-xs font-medium text-slate-500">
                        Acceso total docente
                      </span>
                    ) : s.perfilId && courses.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {courses.map((course) => {
                          const enrolled = s.enrolledBloqueIds.includes(
                            course.id,
                          );
                          return (
                            <button
                              key={course.id}
                              type="button"
                              disabled={isSaving}
                              onClick={() => toggleCourse(s, course.id)}
                              className={`min-h-8 cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 sm:min-h-0 ${
                                enrolled
                                  ? "border-iudex-primary bg-iudex-primary text-white"
                                  : "border-slate-300 bg-slate-50 text-slate-500 hover:border-slate-400 hover:text-slate-700"
                              }`}
                            >
                              {enrolled ? "✓ " : "+ "}
                              {course.tituloVisible}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">
                        Sin carpetas indexadas aún
                      </span>
                    )}
                  </td>

                  <td data-label="Estado" className="px-4 py-4">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                        s.estado === "revocado"
                          ? "bg-red-100 text-red-800"
                          : s.estado === "activo"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {s.estado}
                    </span>
                    <p className="mt-1 text-[11px] text-slate-400">
                      RGPD: {s.politicaAceptada ? "Aceptada" : "Pendiente"}
                    </p>
                  </td>

                  <td data-actions="true" className="px-4 py-4 text-right">
                    {s.rol === "alumno" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => toggleState(s)}
                        className="min-h-9 cursor-pointer rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 sm:min-h-0 sm:py-1"
                      >
                        {s.estado === "revocado" ? "Reactivar" : "Revocar"}
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400">Docente</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
