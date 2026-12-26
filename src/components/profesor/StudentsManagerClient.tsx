"use client";

import { useState } from "react";
import type {
  CourseBloqueOption,
  EstadoAcceso,
} from "@/lib/admin/students-service";

export interface StudentRowDto {
  autorizacionId: string;
  perfilId: string | null;
  email: string;
  nombre: string;
  dni: string | null;
  rol: "alumno" | "profesor";
  estado: EstadoAcceso;
  politicaAceptada: boolean;
  enrolledBloqueIds: string[];
}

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
  const [busy, setBusy] = useState(false);
  const [savingCoursesId, setSavingCoursesId] = useState<string | null>(null);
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

  function toggleCourse(student: StudentRowDto, bloqueId: string) {
    if (!student.perfilId) return;
    const has = student.enrolledBloqueIds.includes(bloqueId);
    const next = has
      ? student.enrolledBloqueIds.filter((id) => id !== bloqueId)
      : [...student.enrolledBloqueIds, bloqueId];
    void updateStudentCourses(student.perfilId, next);
  }

  function applyPreset(student: StudentRowDto, preset: "auxilio" | "tramitacion") {
    if (!student.perfilId) return;
    const next =
      preset === "tramitacion"
        ? courses.map((c) => c.id)
        : courses
            .filter((c) => !c.slug.includes("informatica"))
            .map((c) => c.id);
    void updateStudentCourses(student.perfilId, next);
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleInvite}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 className="text-sm font-bold text-slate-900">
          Autorizar nuevo alumno en lista blanca
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="correo@gmail.com"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-iudex-primary"
          />
          <input
            type="text"
            required
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Nombre y apellidos"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-iudex-primary"
          />
          <input
            type="text"
            value={dni}
            onChange={(e) => setDni(e.target.value)}
            placeholder="DNI (para marcas de agua)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-iudex-primary"
          />
          <button
            type="submit"
            disabled={busy}
            className="cursor-pointer rounded-lg bg-iudex-primary px-4 py-2 text-sm font-semibold text-white hover:bg-iudex-primary-hover disabled:opacity-50"
          >
            {busy ? "Guardando..." : "Añadir alumno"}
          </button>
        </div>
        {feedback ? (
          <p className="mt-3 text-xs font-medium text-emerald-700">{feedback}</p>
        ) : null}
      </form>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
            <tr>
              <th className="px-4 py-3">Alumno</th>
              <th className="px-4 py-3">Cursos / Carpetas permitidas</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3 text-right">Acceso</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {students.map((s) => {
              const isSaving = savingCoursesId === s.perfilId;
              return (
                <tr key={s.autorizacionId} className="align-top">
                  <td className="px-4 py-4">
                    <p className="font-semibold text-slate-900">{s.nombre}</p>
                    <p className="text-xs text-slate-500">{s.email}</p>
                    {s.dni ? (
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                        DNI: {s.dni}
                      </p>
                    ) : null}
                  </td>

                  <td className="px-4 py-4">
                    {s.rol === "profesor" ? (
                      <span className="text-xs font-medium text-slate-500">
                        Acceso total docente
                      </span>
                    ) : s.perfilId && courses.length > 0 ? (
                      <div className="space-y-2">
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
                                className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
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

                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="text-slate-400">Plantillas:</span>
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => applyPreset(s, "auxilio")}
                            className="cursor-pointer font-medium text-iudex-primary underline-offset-2 hover:underline disabled:opacity-50"
                          >
                            Auxilio (sin Informática)
                          </button>
                          <span className="text-slate-300">·</span>
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => applyPreset(s, "tramitacion")}
                            className="cursor-pointer font-medium text-iudex-primary underline-offset-2 hover:underline disabled:opacity-50"
                          >
                            Tramitación (Todos)
                          </button>
                        </div>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">
                        Sin carpetas indexadas aún
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-4">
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

                  <td className="px-4 py-4 text-right">
                    {s.rol === "alumno" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => toggleState(s)}
                        className="cursor-pointer rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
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
