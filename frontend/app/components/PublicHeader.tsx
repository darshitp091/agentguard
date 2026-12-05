"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, ShieldCheck, UserRound } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "../lib/supabase-browser";
import { isSupabaseConfigured } from "../lib/supabase-config";
import { SignOutButton } from "./SignOutButton";

const navigation = [
  { href: "/product", label: "Product" },
  { href: "/integrations", label: "Integrations" },
  { href: "/pricing", label: "Pricing" },
  { href: "/security", label: "Security" },
  { href: "/docs", label: "Docs" },
];

function NavigationLinks() {
  const pathname = usePathname();
  return navigation.map((item) => (
    <Link href={item.href} key={item.href} aria-current={pathname === item.href || pathname.startsWith(`${item.href}/`) ? "page" : undefined}>{item.label}</Link>
  ));
}

export function PublicHeader() {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    isSupabaseConfigured() ? "loading" : "error",
  );

  useEffect(() => {
    if (!isSupabaseConfigured()) return;

    let active = true;
    let changes = 0;
    const supabase = createSupabaseBrowserClient();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (active) {
        if (event !== "INITIAL_SESSION") changes += 1;
        setUser(session?.user ?? null);
        setStatus("ready");
      }
    });
    void supabase.auth.getUser()
      .then(({ data, error }) => {
        if (!active || changes) return;
        if (error && error.name !== "AuthSessionMissingError") {
          setStatus("error");
          return;
        }
        setUser(data.user);
        setStatus("ready");
      })
      .catch(() => {
        if (active && !changes) setStatus("error");
      });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const accountLinks = status === "error" ? (
    <span role="status">Account unavailable</span>
  ) : status === "loading" ? (
    <span role="status">Checking account…</span>
  ) : user ? (
    <>
      <Link href="/console">Your workspaces</Link>
      <SignOutButton />
    </>
  ) : (
    <>
      <Link href="/sign-in">Sign in</Link>
      <Link href="/sign-up">Create account</Link>
    </>
  );

  return (
    <header className="public-header">
      <div className="public-header-inner">
        <Link className="wordmark" href="/" aria-label="AgentGuard home">
          <span className="brand-mark"><ShieldCheck size={17} strokeWidth={2.2} /></span>
          <span>agentguard</span>
        </Link>
        <nav className="public-nav" aria-label="Main navigation"><NavigationLinks /></nav>
        <div className="public-actions">
          {status === "ready" && user ? (
            <details className="public-account">
              <summary aria-label="Account menu"><UserRound size={19} /><span className="sr-only">Account</span></summary>
              <div className="public-account-menu">
                <span>{user.email ?? "Signed in"}</span>
                {accountLinks}
              </div>
            </details>
          ) : status === "ready" ? (
            <>
              <Link className="public-sign-in" href="/sign-in">Sign in</Link>
              <Link className="button button-primary" href="/sign-up">Create account</Link>
            </>
          ) : accountLinks}
        </div>
        {status === "ready" && user && (
          <details className="public-account public-account-mobile">
            <summary aria-label="Account menu"><UserRound size={19} /><span className="sr-only">Account</span></summary>
            <div className="public-account-menu">
              <span>{user.email ?? "Signed in"}</span>
              {accountLinks}
            </div>
          </details>
        )}
        <details className="public-mobile-menu">
          <summary aria-label="Toggle navigation menu"><Menu size={19} /><span>Menu</span></summary>
          <nav aria-label="Mobile navigation">
            <NavigationLinks />
            {user && status === "ready" && <span>{user.email ?? "Signed in"}</span>}
            {accountLinks}
          </nav>
        </details>
      </div>
    </header>
  );
}
