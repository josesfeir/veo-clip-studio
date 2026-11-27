export default function SettingsPage() {
  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-2xl mx-auto">
        <div className="bg-white rounded-xl shadow border border-slate-200 p-8">
          <h1 className="text-2xl font-bold text-slate-900 mb-6">Ajustes</h1>

          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 mb-4">Postiz (publicación)</h2>
              <p className="text-slate-600 text-sm mb-4">
                Conecta tu API key de Postiz y los IDs de canal de TikTok,
                Instagram y YouTube en el archivo <code className="font-mono text-indigo-600">.env</code>
                del backend.
              </p>
            </div>

            <div className="pt-6 border-t border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900 mb-4">Veo (importación)</h2>
              <p className="text-slate-600 text-sm mb-4">
                La importación usa una sesión de navegador autenticada en
                <code className="font-mono text-indigo-600">app.veo.co</code>. Inicia sesión manualmente
                una vez para generar las cookies de Playwright.
              </p>
            </div>

            <div className="pt-6 border-t border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900 mb-4">Seguridad</h2>
              <p className="text-slate-600 text-sm mb-4">
                Las contraseñas se almacenan con hash bcrypt. Las credenciales
                de Postiz se cifran con Fernet (simétrico) en la base de datos.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
