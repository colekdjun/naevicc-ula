import React, { useState } from "react";
import { AlertTriangle, Bell, Check, Clock, Orbit, RotateCcw, UserMinus, X, XCircle } from "lucide-react";
import type { SyncNotificationItem } from "../lib/types";

interface NotificationDrawerProps {
  open: boolean;
  notifications: SyncNotificationItem[];
  onClose: () => void;
  onAcceptSyncRequest: (notificationId: string) => void;
  onRejectSyncRequest: (notificationId: string, reason?: string) => void;
  onUnsyncNotification: (notificationId: string) => void;
  onUndoActivity: (notificationId: string) => void;
  onMarkAllRead: () => void;
}

function formatDateTime(ms: number): string {
  return new Date(ms).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  open,
  notifications,
  onClose,
  onAcceptSyncRequest,
  onRejectSyncRequest,
  onUnsyncNotification,
  onUndoActivity,
  onMarkAllRead,
}) => {
  const [rejectDrafts, setRejectDrafts] = useState<Record<string, string>>({});
  const [rejectOpenId, setRejectOpenId] = useState<string | null>(null);
  const [undoConfirmId, setUndoConfirmId] = useState<string | null>(null);
  const [unsyncConfirmId, setUnsyncConfirmId] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<"all" | "sync_request" | "activity">("all");

  if (!open) return null;

  const filtered = notifications.filter((item) => {
    if (activeFilter === "sync_request") {
      return (
        item.type === "sync_request" ||
        item.type === "sync_accepted" ||
        item.type === "sync_rejected"
      );
    }
    if (activeFilter === "activity") return item.type === "activity";
    return true;
  });

  const pendingSyncCount = notifications.filter(
    (n) => n.type === "sync_request" && n.status === "pending"
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Pusat Notifikasi"
      data-testid="notification-drawer"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md h-full bg-[#FFFFFF] border-l border-[#E6DAC8] shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header — subtitle removed */}
        <div className="px-5 py-4 border-b border-[#E6DAC8] flex items-center justify-between gap-3 bg-[#FCF8F2]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#241F19] text-[#FE5E89] flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="font-display text-lg text-[#241F19]">Notifikasi</h2>
          </div>
          <div className="flex items-center gap-2">
            {notifications.some((n) => !n.read) && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="text-[11px] font-semibold text-[#7A633A] hover:underline cursor-pointer"
              >
                Tandai dibaca
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup halaman notifikasi"
              className="p-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-[#5C5243] hover:text-[#241F19] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="px-5 py-3 border-b border-[#E6DAC8] flex items-center gap-1.5 bg-[#FFFFFF]">
          {(
            [
              { id: "all", label: `Semua (${notifications.length})` },
              {
                id: "sync_request",
                label: `Co÷sync${pendingSyncCount > 0 ? ` (${pendingSyncCount})` : ""}`,
              },
              { id: "activity", label: "Aktivitas" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeFilter === tab.id
                  ? "bg-[#241F19] text-[#FCF8F2]"
                  : "bg-[#FCF8F2]/70 text-[#241F19] border border-[#E6DAC8] hover:bg-[#F4EBDD]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Notification List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {filtered.length === 0 ? (
            <div className="p-6 text-center rounded-2xl bg-[#FCF8F2]/60 border border-dashed border-[#E6DAC8] space-y-2">
              <Bell className="w-7 h-7 text-[#786D5C] mx-auto" aria-hidden="true" />
              <p className="text-xs text-[#5C5243]">
                Belum ada notifikasi pada kategori ini.
              </p>
            </div>
          ) : (
            filtered.map((item) => {
              const isPendingSync = item.type === "sync_request" && item.status === "pending";
              const isRejectFormOpen = rejectOpenId === item.id;
              const canUndoActivity =
                item.type === "activity" && Boolean(item.actionUndo) && !item.undone;
              const isUndoConfirmOpen = undoConfirmId === item.id;
              const isUnsyncConfirmOpen = unsyncConfirmId === item.id;

              return (
                <div
                  key={item.id}
                  data-testid={`notif-item-${item.id}`}
                  className={`p-4 rounded-2xl border space-y-2.5 transition-colors ${
                    !item.read
                      ? "bg-[#FFFFFF] border-[#FE5E89]/60 shadow-xs"
                      : "bg-[#FCF8F2]/60 border-[#E6DAC8]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                          item.type === "sync_request"
                            ? "bg-[#6992C1]/20 text-[#2F5480]"
                            : item.type === "sync_accepted"
                              ? "bg-[#C4AC82]/25 text-[#7A633A]"
                              : item.type === "sync_rejected"
                                ? "bg-[#FE5E89]/20 text-[#A61B44]"
                                : "bg-[#F4EBDD] text-[#241F19]"
                        }`}
                      >
                        {item.type === "sync_request" || item.type === "sync_accepted" ? (
                          <Orbit className="w-4 h-4" aria-hidden="true" />
                        ) : item.type === "sync_rejected" ? (
                          <XCircle className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Clock className="w-4 h-4" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#241F19] truncate">{item.title}</p>
                        <p className="text-[11px] text-[#5C5243] tabular-nums">
                          {formatDateTime(item.createdAtMs)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.fromSyncCode && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#F4EBDD] text-[#241F19]">
                          {item.fromSyncCode}
                        </span>
                      )}
                      {canUndoActivity && (
                        <button
                          type="button"
                          data-testid={`undo-notif-btn-${item.id}`}
                          aria-label={`Batalkan aktivitas ${item.title}`}
                          onClick={() =>
                            setUndoConfirmId(isUndoConfirmOpen ? null : item.id)
                          }
                          className="p-1.5 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-[#5C5243] hover:text-[#A61B44] hover:border-[#FE5E89] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-[#5C5243] leading-relaxed">{item.message}</p>

                  {item.undone && (
                    <p
                      data-testid={`notif-undone-badge-${item.id}`}
                      className="text-[11px] font-semibold text-[#5C5243] inline-flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Aktivitas dibatalkan · Poin Navax &amp; grafik dikembalikan</span>
                    </p>
                  )}

                  {isUndoConfirmOpen && canUndoActivity && (
                    <div
                      data-testid={`undo-confirm-box-${item.id}`}
                      className="p-3 rounded-xl bg-[#FE5E89]/10 border border-[#FE5E89]/45 space-y-2"
                    >
                      <p className="text-[11px] text-[#241F19] font-medium flex items-start gap-1.5 leading-snug">
                        <AlertTriangle className="w-4 h-4 text-[#A61B44] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          Peringatan: Membatalkan aktivitas ini akan mengembalikan poin Navax dan grafik profilmu ke sebelum langkah dijalankan.
                        </span>
                      </p>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setUndoConfirmId(null)}
                          className="px-3 py-1.5 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-[11px] font-semibold text-[#5C5243] hover:bg-[#F4EBDD] cursor-pointer"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          data-testid={`confirm-undo-notif-${item.id}`}
                          onClick={() => {
                            onUndoActivity(item.id);
                            setUndoConfirmId(null);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#FE5E89] hover:bg-[#e84c77] text-[#241F19] text-[11px] font-bold cursor-pointer"
                        >
                          Ya, Kembalikan Poin
                        </button>
                      </div>
                    </div>
                  )}

                  {item.status === "accepted" && (
                    <div className="pt-1 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold text-[#7A633A]">
                          ✓ Permintaan Co÷sync diterima · Terhubung
                        </p>
                        <button
                          type="button"
                          data-testid={`unsync-notif-btn-${item.id}`}
                          onClick={() =>
                            setUnsyncConfirmId(isUnsyncConfirmOpen ? null : item.id)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#FE5E89]/50 bg-[#FE5E89]/12 hover:bg-[#FE5E89]/25 text-[11px] font-semibold text-[#A61B44] cursor-pointer"
                        >
                          <UserMinus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Un-Sync</span>
                        </button>
                      </div>

                      {isUnsyncConfirmOpen && (
                        <div className="p-2.5 rounded-xl bg-[#FE5E89]/10 border border-[#FE5E89]/40 space-y-2">
                          <p className="text-[11px] text-[#241F19]">
                            Lepas koneksi Co÷sync dengan {item.fromName || "rekan"}? Mode Rekan &amp; Bersama akan dinonaktifkan.
                          </p>
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setUnsyncConfirmId(null)}
                              className="px-2.5 py-1 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-[11px] font-semibold text-[#5C5243] cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              data-testid={`confirm-unsync-notif-${item.id}`}
                              onClick={() => {
                                onUnsyncNotification(item.id);
                                setUnsyncConfirmId(null);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#FE5E89] hover:bg-[#e84c77] text-[#241F19] text-[11px] font-bold cursor-pointer"
                            >
                              Ya, Un-Sync
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {item.status === "rejected" && (
                    <p className="text-[11px] font-semibold text-[#A61B44]">
                      ✕ Ditolak{item.rejectReason ? `: "${item.rejectReason}"` : " (tanpa alasan)"}
                    </p>
                  )}

                  {isPendingSync && (
                    <div className="pt-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          data-testid={`accept-sync-${item.id}`}
                          onClick={() => onAcceptSyncRequest(item.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#241F19] hover:bg-[#3A3229] text-[#FCF8F2] text-xs font-semibold cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5 text-[#FE5E89]" aria-hidden="true" />
                          <span>Terima Co÷sync</span>
                        </button>
                        <button
                          type="button"
                          data-testid={`open-reject-sync-${item.id}`}
                          onClick={() =>
                            setRejectOpenId(isRejectFormOpen ? null : item.id)
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E6DAC8] bg-[#FFFFFF] hover:bg-[#FE5E89]/15 hover:text-[#A61B44] text-xs font-semibold text-[#241F19] cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Tolak</span>
                        </button>
                      </div>

                      {isRejectFormOpen && (
                        <div className="p-3 rounded-xl bg-[#FCF8F2]/75 border border-[#E6DAC8] space-y-2">
                          <input
                            type="text"
                            value={rejectDrafts[item.id] ?? ""}
                            onChange={(e) =>
                              setRejectDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                            placeholder="Alasan penolakan (opsional)..."
                            aria-label="Alasan penolakan Co÷sync"
                            className="w-full px-3 py-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-xs text-[#241F19] placeholder:text-[#786D5C]"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onRejectSyncRequest(item.id, undefined);
                                setRejectOpenId(null);
                              }}
                              className="px-3 py-1.5 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-[11px] font-semibold text-[#5C5243] hover:bg-[#F4EBDD] cursor-pointer"
                            >
                              Tolak Tanpa Alasan
                            </button>
                            <button
                              type="button"
                              data-testid={`confirm-reject-sync-${item.id}`}
                              onClick={() => {
                                onRejectSyncRequest(
                                  item.id,
                                  (rejectDrafts[item.id] ?? "").trim() || undefined
                                );
                                setRejectOpenId(null);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#FE5E89] hover:bg-[#e84c77] text-[#241F19] text-[11px] font-bold cursor-pointer"
                            >
                              Kirim Penolakan
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
