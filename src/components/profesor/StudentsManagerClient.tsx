"use client";

import { useState } from "react";
import type { EstadoAcceso } from "@/lib/admin/students-service";

export interface StudentRowDto {
  autorizacionId: string;
  email: string;
  nombre: string;
  dni: string | null;
  rol: "alumno" | "profesor";
  estado: EstadoAcceso;
  politicaAceptada: boolean;
}

export function StudentsManagerClient({
  initialStudents,
}: {
  initialStudents: StudentRowDto[];
}) {
  const [students, setStudents] = useState<StudentRowDto[]>(initialStudents);
  const [email, setEmail] = useState("");
  const [nombre, setNombre] = useState("");
  const [dni, setDni] = useState("");
  const [busy, setBusy] = useState(false);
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
            className="rounded-lg bg-iudex-primary px-4 py-2 text-sm font-semibold text-white hover:bg-iudex-primary-hover disabled:opacity-50"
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
              <th className="px-4 py-3">DNI</th>
              <th className="px-4 py-3">Rol</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3">RGPD</th>
              <th className="px-4 py-3 text-right">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {students.map((s) => (
              <tr key={s.autorizacionId}>
                <td className="px-4 py-3">
                  <p className="font-semibold text-slate-900">{s.nombre}</p>
                  <p className="text-xs text-slate-500">{s.email}</p>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-600">
                  {s.dni ?? "—"}
                </td>
                <td className="px-4 py-3 text-xs capitalize text-slate-700">
                  {s.rol}
                </td>
                <td className="px-4 py-3">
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
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {s.politicaAceptada ? "Aceptada" : "Pendiente"}
                </td>
                <td className="px-4 py-3 text-right">
                  {s.rol === "alumno" ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => toggleState(s)}
                      className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {s.estado === "revocado" ? "Reactivar" : "Revocar"}
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400">Docente</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
