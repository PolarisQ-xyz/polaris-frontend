/** Centred message used by the error and not-found pages. */
export function StatusPage({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-5 text-center">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="mt-3 text-[var(--ink-soft)]">{body}</p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">{children}</div>
    </main>
  );
}
