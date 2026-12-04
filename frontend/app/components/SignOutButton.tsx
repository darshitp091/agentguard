"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createSupabaseBrowserClient } from "../lib/supabase-browser";

export function SignOutButton() {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState("");

  async function signOut() {
    setErrorMessage("");
    try {
      const { error } = await createSupabaseBrowserClient().auth.signOut();
      if (error) throw error;
      router.replace("/");
      router.refresh();
    } catch {
      setErrorMessage("Could not sign out. Try again.");
    }
  }

  return (
    <>
      <button className="auth-text-button" onClick={() => void signOut()} type="button">
        Sign out
      </button>
      {errorMessage && <span className="auth-form-error" role="alert">{errorMessage}</span>}
    </>
  );
}
