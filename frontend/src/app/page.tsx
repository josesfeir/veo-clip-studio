export default function HomePage() {
  return (
    <div className="min-h-screen bg-gray-50 text-slate-900">
      <nav className="border-b bg-white/80 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-2">
              <span className="font-bold text-xl text-slate-900">Veo Clip Studio</span>
            </div>
            <div className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              <a href="/dashboard" className="hover:text-slate-600">Dashboard</a>
              <a href="/import" className="hover:text-slate-600">Importar Veo</a>
              <a href="/gallery" className="hover:text-slate-600">Galería</a>
              <a href="/review" className="hover:text-slate-600">Revisar</a>
              <a href="/publications" className="hover:text-slate-600">Publicaciones</a>
              <a href="/settings" className="hover:text-slate-600">Ajustes</a>
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex flex-col items-center justify-center text-center">
          <h1 className="text-4xl font-bold text-slate-900 mb-4">Veo Clip Studio</h1>
          <p className="text-lg text-slate-600 mb-8 max-w-xl">
            Importa partidos y clips de Veo, edítalos en formato vertical
            <span className="font-mono">9:16</span> y publícalos en TikTok,
            Instagram y YouTube a través de Postiz.
          </p>
          <div className="flex gap-4">
            <a
              href="/import"
              className="px-6 py-3 bg-slate-900 text-white rounded-lg font-medium hover:bg-slate-800 transition"
            >
              Importar desde Veo
            </a>
            <a
              href="/gallery"
              className="px-6 py-3 border border-slate-300 rounded-lg font-medium hover:bg-slate-100 transition"
            >
              Ver galería
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
