export default function HomePage() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <span className="inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
          Step 1 — Project Foundation Ready
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">
          BootcampOS
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Full-Stack Coding Bootcamp Management and Learning Platform. Backend API
          and Frontend workspace are initialized and ready for incremental development.
        </p>
        <div className="mt-6 rounded-lg bg-slate-50 p-4 text-xs text-slate-700">
          <p className="font-semibold text-slate-900">Configured API Base URL:</p>
          <code className="mt-1 block font-mono text-blue-700">
            {apiUrl}/api/health
          </code>
        </div>
      </div>
    </main>
  );
}
