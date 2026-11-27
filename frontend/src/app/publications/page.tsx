import { api } from "@/lib/api";
import { useState, useEffect } from "react";

export default function PublicationsPage() {
  const [publications, setPublications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.listPublications().then((res: any) => {
      setPublications(res.data || []);
      setLoading(false);
    });
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-2xl font-bold text-slate-900 mb-6">Publicaciones</h1>

        {loading ? (
          <div className="text-center py-20 text-slate-500">Cargando...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 bg-white rounded-xl shadow border border-slate-200 overflow-hidden">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">Clip</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">Plataforma</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">Estado</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">Publicado en</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">URL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {publications.map((pub) => (
                  <tr key={pub.id}>
                    <td className="px-6 py-4 text-sm text-slate-900">{pub.clip_id}</td>
                    <td className="px-6 py-4 text-sm text-slate-600">{pub.platform}</td>
                    <td className="px-6 py-4 text-sm">
                      <span
                        className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${
                          pub.status === "published"
                            ? "bg-green-100 text-green-700"
                            : pub.status === "error"
                            ? "bg-red-100 text-red-700"
                            : pub.status === "sending"
                            ? "bg-blue-100 text-blue-700"
                            : "bg-yellow-100 text-yellow-700"
                        }`}
                      >
                        {pub.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-500">
                      {pub.published_at || "-"}
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-500">
                      {pub.platform_post_url || (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                  </tr>
                ))}
                {publications.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                      No hay publicaciones todavía.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
