export function PublicPageHeader({
  eyebrow,
  title,
  description,
}: Readonly<{
  eyebrow: string;
  title: string;
  description: string;
}>) {
  return (
    <header className="public-page-header">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p className="public-page-description">{description}</p>
    </header>
  );
}

export function PublicNotice({
  title,
  children,
  tone = "neutral",
}: Readonly<{
  title: string;
  children: React.ReactNode;
  tone?: "neutral" | "warning";
}>) {
  return (
    <aside className={`public-notice public-notice-${tone}`}>
      <strong>{title}</strong>
      <div>{children}</div>
    </aside>
  );
}
