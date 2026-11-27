import { api } from "@/lib/api";
import { useState, useEffect } from "react";

export default function GalleryPage() {
  const [clips, setClips] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.listClips().then((res: any) => {
      setClips(res.data || []);
      setLoading(false);
    });
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-bold text-slate-900">Galería de clips</h1>
          <button className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700">
            Nuevo clip
          </button>
        </div>

        {loading ? (
          <div className="text-center py-20 text-slate-500">Cargando clips...</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {clips.map((clip) => (
              <div key={clip.id} className="bg-white rounded-xl shadow border border-slate-200 overflow-hidden hover:shadow-md transition">
                {clip.thumbnail_path ? (
                  <img
                    src={clip.thumbnail_path}
                    alt={clip.title}
                    className="w-full h-48 object-cover bg-slate-100"
                  />
                ) : (
                  <div className="w-full h-48 bg-slate-100 flex items-center justify-center">
                    <span className="text-slate-400 text-sm">Sin miniatura</span>
                  </div>
                )}
                <div className="p-4">
                  <h3 className="font-semibold text-slate-900 line-clamp-1">{clip.title}</h3>
                  <p className="text-xs text-slate-500 mt-1">{clip.description || ""}</p>
                  <div className="mt-3 flex items-center gap-2">
                    <span className="text-xs font-medium text-indigo-600">{clip.template}</span>
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full ${
                        clip.status === "approved"
                          ? "bg-green-100 text-green-700"
                          : clip.status === "rejected"
                          ? "bg-red-100 text-red-700"
                          : "bg-yellow-100 text-yellow-700"
                      }`}
                    >
                      {clip.status}
                    </span>
                  </div>
                  <div className="mt-4 flex gap-2">
                    <button className="flex-1 px-3 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-sm text-slate-700">
                      Ver
                    </button>
                    {clip.status === "processed" && (
                      <button className="flex-1 px-3 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700">
                        Revisar
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {clips.length === 0 && (
              <div className="col-span-full text-center py-20 text-slate-500">
                No hay clips en la galería.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
