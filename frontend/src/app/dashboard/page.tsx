import { api } from "@/lib/api";

export default async function DashboardPage() {
  let matches: any[] = [];
  let clips: any[] = [];
  let publications: any[] = [];

  try {
    const [mRes, cRes, pRes] = await Promise.all([
      api.listMatches(),
      api.listClips(),
      api.listPublications(),
    ]);
    matches = mRes.data || [];
    clips = cRes.data || [];
    publications = pRes.data || [];
  } catch (e) {
    console.error("Error cargando dashboard", e);
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-2xl font-bold text-slate-900 mb-8">Dashboard</h1>

        {/* Resumen */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white p-6 rounded-xl shadow border border-slate-200">
            <div className="text-slate-500 text-sm font-medium uppercase tracking-wide">Partidos</div>
            <div className="text-3xl font-bold text-slate-900">{matches.length}</div>
          </div>
          <div className="bg-white p-6 rounded-xl shadow border border-slate-200">
            <div className="text-slate-500 text-sm font-medium uppercase tracking-wide">Clips</div>
            <div className="text-3xl font-bold text-slate-900">{clips.length}</div>
          </div>
          <div className="bg-white p-6 rounded-xl shadow border border-slate-200">
            <div className="text-slate-500 text-sm font-medium uppercase tracking-wide">Publicaciones</div>
            <div className="text-3xl font-bold text-slate-900">{publications.length}</div>
          </div>
        </div>

        {/* Últimos clips */}
        <div className="bg-white rounded-xl shadow border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-lg font-semibold text-slate-900">Clips recientes</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">Título</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">Estado</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">Plantilla</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">Creado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {clips.map((clip) => (
                  <tr key={clip.id} className="hover:bg-slate-50">
                    <td className="px-6 py-4 text-sm text-slate-900">{clip.title}</td>
                    <td className="px-6 py-4 text-sm">
                      <span
                        className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${
                          clip.status === "approved"
                            ? "bg-green-100 text-green-700"
                            : clip.status === "rejected"
                            ? "bg-red-100 text-red-700"
                            : clip.status === "processed"
                            ? "bg-blue-100 text-blue-700"
                            : "bg-yellow-100 text-yellow-700"
                        }`}
                      >
                        {clip.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-600">{clip.template}</td>
                    <td className="px-6 py-4 text-sm text-slate-500">{new Date(clip.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}
                {clips.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-6 py-8 text-center text-slate-500">
                      No hay clips todavía. Importa algunos desde Veo.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
