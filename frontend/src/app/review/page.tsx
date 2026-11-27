import { api } from "@/lib/api";
import { useState, useEffect } from "react";

export default function ReviewPage() {
  const [clips, setClips] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.listClips({ status: "processed" }).then((res: any) => {
      setClips(res.data || []);
      setLoading(false);
    });
  }, []);

  const approve = async (id: string) => {
    await api.approveClip(id);
    setClips(clips.map((c) => (c.id === id ? { ...c, status: "approved" } : c)));
  };

  const reject = async (id: string) => {
    await api.rejectClip(id);
    setClips(clips.map((c) => (c.id === id ? { ...c, status: "rejected" } : c)));
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-5xl mx-auto">
        <h1 className="text-2xl font-bold text-slate-900 mb-6">Revisar clips para publicación</h1>

        {loading ? (
          <div className="text-center py-20 text-slate-500">Cargando...</div>
        ) : clips.length === 0 ? (
          <div className="text-center py-20 text-slate-500">
            No hay clips pendientes de revisión.
          </div>
        ) : (
          <div className="space-y-4">
            {clips.map((clip) => (
              <div
                key={clip.id}
                className="bg-white rounded-xl shadow border border-slate-200 p-6"
              >
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">{clip.title}</h2>
                    <p className="text-slate-600 text-sm">{clip.description || ""}</p>
                  </div>
                  <span className="text-xs font-medium text-indigo-600 bg-indigo-50 px-2 py-1 rounded">
                    {clip.template}
                  </span>
                </div>
                {clip.thumbnail_path ? (
                  <div className="w-full h-64 bg-slate-100 rounded-lg mb-4 flex items-center justify-center overflow-hidden relative">
                    <img
                      src={clip.thumbnail_path}
                      alt={clip.title}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-2 right-2 bg-black/50 px-2 py-1 rounded text-white text-xs">
                      9:16 Vertical
                    </div>
                  </div>
                ) : null}
                <div className="flex gap-3">
                  <button
                    onClick={() => approve(clip.id)}
                    disabled={clip.status === "approved"}
                    className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg font-medium disabled:opacity-50 hover:bg-green-700 transition"
                  >
                    Aprobar
                  </button>
                  <button
                    onClick={() => reject(clip.id)}
                    disabled={clip.status === "rejected"}
                    className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg font-medium disabled:opacity-50 hover:bg-red-700 transition"
                  >
                    Rechazar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
