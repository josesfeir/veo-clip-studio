import { useState } from "react";
import { api } from "@/lib/api";

export default function ImportPage() {
  const [veoUrl, setVeoUrl] = useState("");
  const [matchName, setMatchName] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("loading");
    try {
      // 1. Crear partido
      const matchRes = await api.createMatch({
        name: matchName || "Partido importado",
        veo_match_url: veoUrl || undefined,
      });
      const matchId = matchRes.data.id;

      // 2. Crear clip asociado
      await api.createClip({
        match_id: matchId,
        title: `Clip de ${matchName || "partido"}`,
        template: "highlight",
      });

      setStatus("success");
      setMessage("Partido y clip importados correctamente");
    } catch (err: any) {
      setStatus("error");
      setMessage(
        err.response?.data?.detail || "Error al importar desde Veo"
      );
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-2xl mx-auto">
        <div className="bg-white rounded-xl shadow border border-slate-200 p-8">
          <h1 className="text-2xl font-bold text-slate-900 mb-6">Importar desde Veo</h1>
          <p className="text-slate-600 mb-6">
            Pega la URL del partido de Veo (app.veo.co) o sube un ZIP de clips
            descargado manualmente.
          </p>

          <form onSubmit={handleImport} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                URL del partido de Veo
              </label>
              <input
                type="url"
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                placeholder="https://app.veo.co/..."
                value={veoUrl}
                onChange={(e) => setVeoUrl(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Nombre del partido
              </label>
              <input
                type="text"
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                placeholder="Real Madrid - Barcelona"
                value={matchName}
                onChange={(e) => setMatchName(e.target.value)}
              />
            </div>
            <button
              type="submit"
              disabled={status === "loading"}
              className="w-full px-6 py-3 bg-indigo-600 text-white rounded-lg font-medium disabled:opacity-50 hover:bg-indigo-700 transition"
            >
              {status === "loading" ? "Importando..." : "Importar partido y crear clip"}
            </button>
          </form>

          {status === "success" && (
            <div className="mt-6 p-4 bg-green-50 border border-green-200 rounded-lg text-green-700">
              {message}
            </div>
          )}
          {status === "error" && (
            <div className="mt-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
              {message}
            </div>
          )}
        </div>

        <div className="mt-6 bg-white rounded-xl shadow border border-slate-200 p-6">
          <h2 className="text-lg font-semibold text-slate-900 mb-4">Alternativa: ZIP de Veo</h2>
          <p className="text-slate-600 text-sm mb-4">
            Descarga un ZIP de clips desde la web de Veo e impórtalo localmente
            (el backend extraerá los videos automáticamente).
          </p>
          <input
            type="file"
            accept=".zip"
            className="w-full text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
          />
        </div>
      </div>
    </div>
  );
}
