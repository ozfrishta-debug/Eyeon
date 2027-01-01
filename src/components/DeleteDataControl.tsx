"use client";

import { useState } from "react";
import { api } from "@/lib/format";

const LOCAL_KEYS = ["eyeon_map_style", "peekspot_install_dismissed", "eyeon_lang"];

export function clearLocalAppData() {
  try {
    for (const key of LOCAL_KEYS) window.localStorage.removeItem(key);
    window.localStorage.clear();
    window.sessionStorage.clear();
  } catch {
    // The next visit still starts a new profile if storage is unavailable.
  }
}

export default function DeleteDataControl({
  compact = false,
  onDeleted,
}: {
  compact?: boolean;
  onDeleted?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirmDelete() {
    setBusy(true);
    setError("");
    try {
      await api("/api/session", { method: "DELETE" });
      clearLocalAppData();
      onDeleted?.();
      window.location.assign("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "לא ניתן למחוק את הנתונים");
      setBusy(false);
    }
  }

  return (
    <div className={compact ? "delete-data is-compact" : "delete-data"}>
      <button type="button" className="tiny delete-data-btn" onClick={() => setOpen(true)}>
        מחק את הנתונים שלי
      </button>
      {open && (
        <div className="delete-dialog" role="dialog" aria-modal="true" aria-labelledby="delete-data-title">
          <div className="delete-dialog-card">
            <h2 id="delete-data-title">למחוק את הנתונים?</h2>
            <p>
              הפעולה מוחקת את הפרופיל האנונימי, הבקשות, ההעלאות, חוות הדעת ורישומי הארנק מהשרת,
              ומנקה את ההפעלה והאחסון במכשיר. אחר כך האפליקציה מתחילה מחדש. אי אפשר לבטל את המחיקה.
            </p>
            {error && <p className="delete-error">{error}</p>}
            <div className="row">
              <button type="button" className="ghost" disabled={busy} onClick={() => setOpen(false)}>ביטול</button>
              <button type="button" className="primary" disabled={busy} onClick={() => void confirmDelete()}>
                {busy ? "מוחק…" : "מחק לצמיתות"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
