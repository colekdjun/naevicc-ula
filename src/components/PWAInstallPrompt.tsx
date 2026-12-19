import React, { useState } from "react";
import { Download, Share, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";
import { savePwaFeedback } from "../lib/firebase";
import { NaeviccWordmark } from "./NaeviccWordmark";

interface PWAInstallPromptProps {
  userName?: string;
}

const DISMISSED_KEY = "pk_pwa_prompt_done_v1";

export const PWAInstallPrompt: React.FC<PWAInstallPromptProps> = ({ userName }) => {
  const { isInstallable, isInstalled, platform, isIOS, install } = usePWAInstall();
  const [hidden, setHidden] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DISMISSED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [mode, setMode] = useState<"prompt" | "guide" | "reason" | "saved">("prompt");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (isInstalled || hidden) return null;

  const dismissForever = () => {
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // ignore storage errors
    }
    setHidden(true);
  };

  const handleInstallClick = async () => {
    setError(null);
    if (isInstallable) {
      const outcome = await install();
      if (outcome === "accepted") {
        dismissForever();
        return;
      }
      if (outcome === "dismissed") {
        setMode("reason");
        return;
      }
    }
    setMode("guide");
  };

  const handleReasonSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = reason.trim();
    if (clean.length < 2) {
      setError("Tulis alasan singkat dulu.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await savePwaFeedback({ reason: clean, platform, userName });
      setMode("saved");
      setTimeout(() => {
        dismissForever();
      }, 1500);
    } catch {
      setError("Gagal menyimpan ke database. Coba lagi sebentar.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="region"
      aria-label="Pasang Aplikasi"
      data-testid="pwa-install-banner"
      className="fixed bottom-[92px] md:bottom-5 left-1/2 -translate-x-1/2 md:left-auto md:right-5 md:translate-x-0 z-40 w-[calc(100%-1.5rem)] max-w-sm rounded-2xl bg-[#FFFFFF]/95 backdrop-blur-md border border-[#E6DAC8] px-3.5 py-2.5 shadow-lg"
    >
      {mode === "prompt" && (
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F4EBDD]/90 border border-[#E6DAC8] flex items-center justify-center shrink-0">
              <Download className="w-5 h-5 text-[#7A633A]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-[13px] sm:text-sm text-[#241F19] leading-tight whitespace-nowrap">
                Install <NaeviccWordmark />
              </p>
              <p className="text-[11px] text-[#5C5243] truncate">
                {isIOS
                  ? "Tambah ke Layar Utama"
                  : platform === "android"
                    ? "Pasang ke Layar Utama"
                    : "Akses cepat di layar utama"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="pwa-install-btn"
              onClick={handleInstallClick}
              className="inline-flex items-center justify-center px-3 py-1.5 rounded-xl bg-[#241F19] hover:bg-[#3A3229] text-[#FCF8F2] text-xs font-semibold min-h-[36px] cursor-pointer whitespace-nowrap"
            >
              Install
            </button>
            <button
              type="button"
              data-testid="pwa-later-btn"
              onClick={() => setMode("reason")}
              className="px-2.5 py-1.5 rounded-xl border border-[#E6DAC8] bg-[#FCF8F2]/90 hover:bg-[#F4EBDD] text-[#241F19] text-xs font-semibold min-h-[36px] cursor-pointer whitespace-nowrap"
            >
              Lain kali
            </button>
            <button
              type="button"
              onClick={dismissForever}
              aria-label="Tutup banner pasang aplikasi"
              className="p-1.5 rounded-lg text-[#786D5C] hover:text-[#241F19] hover:bg-[#F4EBDD]/70 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {mode === "guide" && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="font-display text-sm text-[#241F19]">
              {isIOS ? "Cara Pasang di iPhone" : "Cara Pasang di Perangkat"}
            </p>
            <button
              type="button"
              onClick={() => setMode("prompt")}
              className="text-[#786D5C] hover:text-[#241F19] p-1 cursor-pointer"
              aria-label="Kembali"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
          {isIOS ? (
            <ol className="text-xs text-[#5C5243] space-y-1 list-decimal pl-4">
              <li>
                Ketuk ikon{" "}
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Share className="w-4 h-4" aria-hidden="true" /> Bagikan
                </span>{" "}
                di Safari.
              </li>
              <li>
                Pilih <strong>Tambah ke Layar Utama</strong>.
              </li>
            </ol>
          ) : (
            <ol className="text-xs text-[#5C5243] space-y-1 list-decimal pl-4">
              <li>Buka menu browser (ikon pasang di kolom alamat atau menu titik tiga).</li>
              <li>
                Pilih <strong>Instal aplikasi</strong> atau <strong>Tambah ke layar utama</strong>.
              </li>
            </ol>
          )}
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={dismissForever}
              className="px-4 py-2 rounded-xl bg-[#241F19] text-[#FCF8F2] text-xs font-semibold min-h-[36px] cursor-pointer"
            >
              Mengerti
            </button>
            <button
              type="button"
              onClick={() => setMode("reason")}
              className="px-3.5 py-2 rounded-xl border border-[#E6DAC8] text-xs text-[#5C5243] hover:bg-[#F4EBDD] min-h-[36px] cursor-pointer"
            >
              Lain kali
            </button>
          </div>
        </div>
      )}

      {mode === "reason" && (
        <form onSubmit={handleReasonSubmit} className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label htmlFor="pwa-decline-reason" className="font-display text-sm text-[#241F19]">
              Kenapa belum mau pasang sekarang?
            </label>
            <button
              type="button"
              onClick={() => setMode("prompt")}
              aria-label="Tutup form"
              className="text-[#786D5C] hover:text-[#241F19] p-1 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="pwa-decline-reason"
              type="text"
              data-testid="pwa-reason-input"
              maxLength={300}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Tulis alasanmu (misal: masih coba dulu di browser)..."
              className="flex-1 px-3 py-2 rounded-xl border border-[#E6DAC8] bg-[#FCF8F2]/60 text-xs text-[#241F19] placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#C4AC82]/45 min-h-[38px]"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="submit"
                disabled={saving}
                data-testid="pwa-reason-submit"
                className="px-4 py-2 rounded-xl bg-[#241F19] hover:bg-[#3A3229] disabled:opacity-60 text-[#FCF8F2] text-xs font-semibold min-h-[38px] cursor-pointer"
              >
                {saving ? "Menyimpan..." : "Kirim"}
              </button>
              <button
                type="button"
                onClick={() => setMode("prompt")}
                className="px-3 py-2 rounded-xl border border-[#E6DAC8] text-xs text-[#5C5243] hover:bg-[#F4EBDD] min-h-[38px] cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>
          {error && <p className="text-[11px] text-[#A61B44]">{error}</p>}
        </form>
      )}

      {mode === "saved" && (
        <p
          className="text-xs font-medium text-[#7A633A] py-1 text-center"
          data-testid="pwa-reason-saved"
        >
          Terima kasih, alasan sudah tersimpan.
        </p>
      )}
    </div>
  );
};
