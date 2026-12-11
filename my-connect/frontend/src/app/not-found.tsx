import Link from "next/link";

export default function NotFound() {
  return (
    <main className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-center space-y-4">
      <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-brand-400 font-black text-xl">
        404
      </div>
      <h1 className="text-xl font-bold text-white">Page Not Found</h1>
      <p className="text-xs text-slate-400 max-w-sm">
        The requested MY CONNECT route does not exist.
      </p>
      <Link
        href="/login"
        className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-xs font-semibold text-white transition-colors"
      >
        Return to Login
      </Link>
    </main>
  );
}
