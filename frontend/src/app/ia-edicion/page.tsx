"use client";

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import {
  Scissors,
  Sparkles,
  Play,
  ClipboardList,
  Film,
  LayoutTemplate,
  Wand2,
  MessageSquare,
  Save,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

interface CutPoint {
  start: number;
  end: number;
  reason: string;
}

interface ClipItem {
  id: string;
  title: string;
  description: string | null;
  status: string;
  template: string;
  crop_mode: string;
  slow_motion: boolean;
  duration_seconds: number | null;
}

export default function IAEdicionPage() {
  const [clips, setClips] = useState<ClipItem[]>([]);
  const [selectedClip, setSelectedClip] = useState<ClipItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [cuts, setCuts] = useState<CutPoint[]>([]);
  const [suggestedTitle, setSuggestedTitle] = useState("");
  const [suggestedDescription, setSuggestedDescription] = useState("");
  const [recommendedTemplate, setRecommendedTemplate] = useState("");
  const [templateReason, setTemplateReason] = useState("");
  const [enhancedTitle, setEnhancedTitle] = useState("");
  const [enhancedDescription, setEnhancedDescription] = useState("");
  const [enhancedTemplate, setEnhancedTemplate] = useState("");
  const [enhancedCropMode, setEnhancedCropMode] = useState("");
  const [enhancedSlowMotion, setEnhancedSlowMotion] = useState(false);
  const [enhancedReasoning, setEnhancedReasoning] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"cuts" | "title" | "template" | "enhance">("cuts");

  // Cargar clips al montar
  useEffect(() => {
    const cargarClips = async () => {
      try {
        const res = await api.listClips({ limit: 50 });
        const data = res.data || [];
        setClips(data);
        if (data.length > 0) {
          setSelectedClip(data[0]);
        }
      } catch (e) {
        console.error("Error cargando clips", e);
      }
    };
    cargarClips();
  }, []);

  const handleSuggestCuts = useCallback(async () => {
    if (!selectedClip) return;
    if (!selectedClip.duration_seconds || selectedClip.duration_seconds <= 0) {
      setError("El clip no tiene duración definida");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.suggestCuts({
        duration_seconds: selectedClip.duration_seconds,
        template: selectedClip.template,
        sport: "futbol",
      });
      setCuts(res.data.cuts || []);
      setSuccess("Puntos de corte sugeridos por IA");
    } catch (e: any) {
      setError(e.response?.data?.detail || "Error sugeriendo puntos de corte");
    } finally {
      setLoading(false);
    }
  }, [selectedClip]);

  const handleGenerateTitleDesc = useCallback(async () => {
    if (!selectedClip) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.generateTitleAndDescription({
        title: selectedClip.title,
        template: selectedClip.template,
        platform: "tiktok",
        match_name: undefined,
        competition: undefined,
      });
      setSuggestedTitle(res.data.title || "");
      setSuggestedDescription(res.data.description || "");
      setSuccess("Título y descripción generados por IA");
    } catch (e: any) {
      setError(e.response?.data?.detail || "Error generando título y descripción");
    } finally {
      setLoading(false);
    }
  }, [selectedClip]);

  const handleRecommendTemplate = useCallback(async () => {
    if (!selectedClip) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.recommendTemplate({
        action_type: selectedClip.template,
        sport: "futbol",
      });
      setRecommendedTemplate(res.data.template || "highlight");
      setTemplateReason(res.data.reason || "");
      setSuccess("Plantilla recomendada por IA");
    } catch (e: any) {
      setError(e.response?.data?.detail || "Error recomendando plantilla");
    } finally {
      setLoading(false);
    }
  }, [selectedClip]);

  const handleEnhance = useCallback(async () => {
    if (!selectedClip) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.enhanceClip({
        clip_title: selectedClip.title,
        clip_description: selectedClip.description || undefined,
        template: selectedClip.template,
        crop_mode: selectedClip.crop_mode,
        slow_motion: selectedClip.slow_motion,
      });
      setEnhancedTitle(res.data.title || "");
      setEnhancedDescription(res.data.description || "");
      setEnhancedTemplate(res.data.template || "");
      setEnhancedCropMode(res.data.crop_mode || "");
      setEnhancedSlowMotion(res.data.slow_motion ?? false);
      setEnhancedReasoning(res.data.reasoning || "");
      setSuccess("Mejoras de IA aplicadas (previsualiza y guarda)");
    } catch (e: any) {
      setError(e.response?.data?.detail || "Error mejorando con IA");
    } finally {
      setLoading(false);
    }
  }, [selectedClip]);

  const handleApplyEnhance = useCallback(async () => {
    if (!selectedClip) return;
    setLoading(true);
    setError(null);
    try {
      await api.updateClip(selectedClip.id, {
        title: enhancedTitle || selectedClip.title,
        description: enhancedDescription || selectedClip.description,
        template: enhancedTemplate || selectedClip.template,
        crop_mode: enhancedCropMode || selectedClip.crop_mode,
        slow_motion: enhancedSlowMotion,
      });
      setSuccess("Cambios guardados en el clip");
      // Recargar clips para reflejar cambios
      const res = await api.listClips({ limit: 50 });
      setClips(res.data || []);
    } catch (e: any) {
      setError(e.response?.data?.detail || "Error guardando cambios");
    } finally {
      setLoading(false);
    }
  }, [selectedClip, enhancedTitle, enhancedDescription, enhancedTemplate, enhancedCropMode, enhancedSlowMotion]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  return (
    <div className="min-h-screen bg-gray-50 text-slate-900">
      <nav className="border-b bg-white/80 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-2">
                <Sparkles className="text-purple-500" size={20} />
                <span className="font-bold text-xl text-slate-900">Veo Clip Studio</span>
              </span>
            </div>
            <div className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              <a href="/dashboard" className="hover:text-slate-600">Dashboard</a>
              <a href="/import" className="hover:text-slate-600">Importar Veo</a>
              <a href="/gallery" className="hover:text-slate-600">Galería</a>
              <a href="/review" className="hover:text-slate-600">Revisar</a>
              <a href="/publications" className="hover:text-slate-600">Publicaciones</a>
              <a href="/ia-edicion" className="text-purple-600 font-semibold">Edición IA</a>
              <a href="/settings" className="hover:text-slate-600">Ajustes</a>
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 mb-1">Edición asistida por IA</h1>
            <p className="text-slate-600">
              Usa Claude para sugerir puntos de corte, generar títulos, descripciones y
              recomendar plantillas para tus clips verticales 9:16.
            </p>
          </div>
        </div>

        {/* Error / Success */}
        {error && (
          <div className="mb-6 p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 flex items-start gap-3">
            <AlertCircle size={20} className="mt-0.5 shrink-0" />
            <span className="text-sm">{error}</span>
          </div>
        )}
        {success && (
          <div className="mb-6 p-4 rounded-lg bg-green-50 border border-green-200 text-green-800 flex items-start gap-3">
            <CheckCircle2 size={20} className="mt-0.5 shrink-0" />
            <span className="text-sm">{success}</span>
          </div>
        )}

        {/* Selector de clip */}
        <div className="mb-8 bg-white rounded-xl shadow border border-slate-200 p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <Film className="text-slate-500" size={20} />
              <h2 className="text-lg font-semibold text-slate-900">Seleccionar clip</h2>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>Clips disponibles: {clips.length}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {clips.length === 0 ? (
              <div className="col-span-3 py-8 text-center text-slate-500">
                No hay clips importados. Ve a <a href="/import" className="text-purple-600 hover:underline">Importar desde Veo</a>.
              </div>
            ) : (
              clips.map((clip) => (
                <button
                  key={clip.id}
                  onClick={() => {
                    setSelectedClip(clip);
                    setCuts([]);
                    setSuggestedTitle("");
                    setSuggestedDescription("");
                    setRecommendedTemplate("");
                    setTemplateReason("");
                    setEnhancedTitle("");
                    setEnhancedDescription("");
                    setEnhancedTemplate("");
                    setEnhancedCropMode("");
                    setEnhancedSlowMotion(false);
                    setEnhancedReasoning("");
                  }}
                  className={`flex flex-col items-center p-4 rounded-lg border transition-all ${
                    selectedClip?.id === clip.id
                      ? "border-purple-500 bg-purple-50 shadow-sm"
                      : "border-slate-200 hover:border-slate-400 hover:bg-slate-50"
                  }`}
                >
                  <div className="w-16 h-16 bg-slate-100 rounded-lg flex items-center justify-center mb-3 text-slate-400">
                    <Play size={24} />
                  </div>
                  <h3 className="font-medium text-slate-900 text-sm mb-1 truncate w-full">{clip.title}</h3>
                  <span className="text-xs px-2 py-1 rounded-full border ${
                    clip.status === "approved"
                      ? "bg-green-100 text-green-700 border-green-200"
                      : clip.status === "processed"
                      ? "bg-blue-100 text-blue-700 border-blue-200"
                      : "bg-yellow-100 text-yellow-700 border-yellow-200"
                  }">
                    {clip.status}
                  </span>
                  <p className="text-xs text-slate-500 mt-2">
                    {selectedClip?.id === clip.id && clip.duration_seconds
                      ? formatTime(clip.duration_seconds)
                      : clip.template}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>

        {!selectedClip && (
          <div className="text-center py-20 text-slate-500">
            <span>Selecciona un clip para comenzar la edición asistida por IA</span>
          </div>
        )}

        {selectedClip && (
          <>
            {/* Tabs */}
            <div className="mb-6 flex gap-1 border-b border-slate-200">
              {[
                { id: "cuts", label: "Puntos de corte", icon: <Scissors size={18} /> },
                { id: "title", label: "Título y descripción", icon: <MessageSquare size={18} /> },
                { id: "template", label: "Plantilla", icon: <LayoutTemplate size={18} /> },
                { id: "enhance", label: "Mejoras IA", icon: <Wand2 size={18} /> },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`-mb-px border-b-2 px-4 py-3 text-sm font-medium transition-all ${
                    activeTab === tab.id
                      ? "border-purple-500 text-purple-600"
                      : "border-transparent text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {tab.icon} {tab.label}
                </button>
              ))}
            </div>

            {/* Contenido de tabs */}
            <div className="bg-white rounded-xl shadow border border-slate-200 p-6 min-h-[500px]">
              {activeTab === "cuts" && (
                <div className="space-y-6">
                  <div className="flex items-center gap-3 mb-4">
                    <Scissors className="text-purple-600" size={24} />
                    <h3 className="text-lg font-semibold text-slate-900">Puntos de corte sugeridos por IA</h3>
                  </div>
                  <p className="text-slate-600 mb-4">
                    Claude analiza la duración del clip y sugiere intervalos de tiempo
                    para extraer los momentos más emocionantes en formato vertical 9:16.
                  </p>

                  <div className="flex items-center gap-4 mb-6">
                    <button
                      onClick={handleSuggestCuts}
                      disabled={loading}
                      className="flex items-center gap-2 px-5 py-2.5 bg-purple-600 text-white rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed transition"
                    >
                      {loading ? (
                        <>
                          <svg className="animate-spin -ml-1 mr-2 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 2 5.373 2 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          Sugiriendo cortes...
                        </>
                      : (
                        <>
                          <Sparkles size={18} />
                          Sugerir puntos de corte
                        </>
                      )}
                    </button>
                    <span className="text-sm text-slate-500">
                      Duración: {selectedClip.duration_seconds ? formatTime(selectedClip.duration_seconds) : "N/A"}
                    </span>
                  </div>

                  {cuts.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {cuts.map((cut, i) => (
                        <div key={i} className="p-4 rounded-lg border border-slate-200 bg-slate-50">
                          <div className="flex justify-between items-start mb-2">
                            <span className="font-mono text-sm font-semibold text-slate-900">
                              {formatTime(cut.start)} → {formatTime(cut.end)}
                            </span>
                            <span className="text-xs font-medium bg-purple-100 text-purple-700 px-2 py-1 rounded">
                              Corte #{i + 1}
                            </span>
                          </div>
                          <p className="text-sm text-slate-600">{cut.reason}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-8 text-center text-slate-400">
                      No hay cortes sugeridos todavía. Haz clic en "Sugerir puntos de corte".
                    </div>
                  )}
                </div>
              )}

              {activeTab === "title" && (
                <div className="space-y-6">
                  <div className="flex items-center gap-3 mb-4">
                    <MessageSquare className="text-purple-600" size={24} />
                    <h3 className="text-lg font-semibold text-slate-900">Título y descripción generados por IA</h3>
                  </div>
                  <p className="text-slate-600 mb-4">
                    Claude crea un título atractivo y una descripción con hashtags optimizada
                    para TikTok, Instagram y YouTube Shorts.
                  </p>

                  <div className="flex items-center gap-4 mb-6">
                    <button
                      onClick={handleGenerateTitleDesc}
                      disabled={loading}
                      className="flex items-center gap-2 px-5 py-2.5 bg-purple-600 text-white rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed transition"
                    >
                      {loading ? (
                        <>
                          <svg className="animate-spin -ml-1 mr-2 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 2 5.373 2 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          Generando...
                        </>
                      : (
                        <>
                          <Sparkles size={18} />
                          Generar título y descripción
                        </>
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">Título sugerido</label>
                      <textarea
                        value={suggestedTitle}
                        onChange={(e) => setSuggestedTitle(e.target.value)}
                        rows={3}
                        className="w-full p-3 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none"
                        placeholder="El título aparecerá aquí..."
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">Descripción sugerida</label>
                      <textarea
                        value={suggestedDescription}
                        onChange={(e) => setSuggestedDescription(e.target.value)}
                        rows={6}
                        className="w-full p-3 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none"
                        placeholder="La descripción con hashtags aparecerá aquí..."
                      />
                    </div>
                  </div>

                  <div className="flex gap-3 pt-4">
                    <button
                      onClick={() => {
                        if (selectedClip) {
                          api.updateClip(selectedClip.id, {
                            title: suggestedTitle || selectedClip.title,
                            description: suggestedDescription || selectedClip.description,
                          });
                          setSuccess("Título y descripción guardados");
                        }
                      }}
                      disabled={loading || !suggestedTitle}
                      className="px-5 py-2.5 bg-slate-900 text-white rounded-lg font-medium disabled:opacity-50 transition hover:bg-slate-800"
                    >
                      <Save size={18} className="mr-2" />
                      Aplicar al clip
                    </button>
                  </div>
                </div>
              )}

              {activeTab === "template" && (
                <div className="space-y-6">
                  <div className="flex items-center gap-3 mb-4">
                    <LayoutTemplate className="text-purple-600" size={24} />
                    <h3 className="text-lg font-semibold text-slate-900">Plantilla recomendada por IA</h3>
                  </div>
                  <p className="text-slate-600 mb-4">
                    Claude recomienda la plantilla Remotion más adecuada (Goal, Highlight o Save)
                    según el tipo de acción del clip.
                  </p>

                  <div className="flex items-center gap-4 mb-6">
                    <button
                      onClick={handleRecommendTemplate}
                      disabled={loading}
                      className="flex items-center gap-2 px-5 py-2.5 bg-purple-600 text-white rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed transition"
                    >
                      {loading ? (
                        <>
                          <svg className="animate-spin -ml-1 mr-2 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 2 5.373 2 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          Recomendando...
                        </>
                      : (
                        <>
                          <Sparkles size={18} />
                          Recomendar plantilla
                        </>
                      )}
                    </button>
                  </div>

                  {recommendedTemplate && (
                    <div className="p-6 rounded-xl border-2 border-purple-200 bg-purple-50">
                      <div className="flex items-center gap-4 mb-4">
                        <div className="p-3 rounded-xl bg-purple-100 text-purple-600">
                          <LayoutTemplate size={28} />
                        </div>
                        <div>
                          <h4 className="text-lg font-bold text-slate-900">{recommendedTemplate}</h4>
                          <p className="text-slate-600 text-sm">Plantilla recomendada</p>
                        </div>
                      </div>
                      <p className="text-slate-700">{templateReason}</p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {["goal", "highlight", "save"].map((tpl) => (
                      <div
                        key={tpl}
                        className={`p-4 rounded-lg border transition-all ${
                          recommendedTemplate === tpl
                            ? "border-purple-500 bg-purple-50 ring-2 ring-purple-200"
                            : "border-slate-200 hover:border-slate-400"
                        }`}
                      >
                        <div className="text-xl mb-2">{tpl === "goal" ? "⚽" : tpl === "save" ? "🧤" : "✨"}</div>
                        <h4 className="font-semibold text-slate-900">{tpl}</h4>
                        <p className="text-xs text-slate-500 mt-1">
                          {tpl === "goal" ? "¡GOOOOL!" : tpl === "save" ? "¡QUÉ ATAJADÓN!" : "¡QUÉ JUGADA!"}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === "enhance" && (
                <div className="space-y-6">
                  <div className="flex items-center gap-3 mb-4">
                    <Wand2 className="text-purple-600" size={24} />
                    <h3 className="text-lg font-semibold text-slate-900">Mejoras sugeridas por IA</h3>
                  </div>
                  <p className="text-slate-600 mb-4">
                    Claude analiza los metadatos actuales del clip y sugiere mejoras en
                    título, descripción, plantilla, modo de recorte y cámara lenta.
                  </p>

                  <div className="flex items-center gap-4 mb-6">
                    <button
                      onClick={handleEnhance}
                      disabled={loading}
                      className="flex items-center gap-2 px-5 py-2.5 bg-purple-600 text-white rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed transition"
                    >
                      {loading ? (
                        <>
                          <svg className="animate-spin -ml-1 mr-2 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 2 5.373 2 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          Analizando...
                        </>
                      : (
                        <>
                          <Sparkles size={18} />
                          Mejorar con IA
                        </>
                      )}
                    </button>
                  </div>

                  {enhancedTitle && (
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">Título mejorado</label>
                        <input
                          value={enhancedTitle}
                          onChange={(e) => setEnhancedTitle(e.target.value)}
                          className="w-full p-3 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">Descripción mejorada</label>
                        <textarea
                          value={enhancedDescription}
                          onChange={(e) => setEnhancedDescription(e.target.value)}
                          rows={3}
                          className="w-full p-3 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none"
                        />
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-slate-700 mb-2">Plantilla</label>
                          <select
                            value={enhancedTemplate}
                            onChange={(e) => setEnhancedTemplate(e.target.value)}
                            className="w-full p-3 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none"
                          >
                            <option value="goal">goal - ¡GOOOOL!</option>
                            <option value="highlight">highlight - ¡QUÉ JUGADA!</option>
                            <option value="save">save - ¡QUÉ ATAJADÓN!</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-slate-700 mb-2">Recorte</label>
                          <select
                            value={enhancedCropMode}
                            onChange={(e) => setEnhancedCropMode(e.target.value)}
                            className="w-full p-3 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none"
                          >
                            <option value="central">central</option>
                            <option value="configurable">configurable</option>
                            <option value="dynamic">dynamic</option>
                            <option value="blurred-background">blurred-background</option>
                          </select>
                        </div>
                        <div className="flex items-end">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={enhancedSlowMotion}
                              onChange={(e) => setEnhancedSlowMotion(e.target.checked)}
                              className="rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                            />
                            <span className="text-sm font-medium text-slate-700">Cámara lenta</span>
                          </label>
                        </div>
                      </div>
                      {enhancedReasoning && (
                        <div className="p-4 rounded-lg border border-slate-200 bg-slate-50">
                          <p className="text-sm text-slate-600 italic">{enhancedReasoning}</p>
                        </div>
                      )}
                      <button
                        onClick={handleApplyEnhance}
                        disabled={loading || !enhancedTitle}
                        className="px-6 py-2.5 bg-slate-900 text-white rounded-lg font-medium disabled:opacity-50 transition hover:bg-slate-800"
                      >
                        <Save size={18} className="mr-2" />
                        Guardar mejoras
                      </button>
                    </div>
                  )}

                  {!enhancedTitle && (
                    <div className="py-8 text-center text-slate-400">
                      <span>No hay mejoras sugeridas todavía. Haz clic en "Mejorar con IA".</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
