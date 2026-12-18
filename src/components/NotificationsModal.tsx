import React from 'react';
import { X, Bell, CheckCheck, Clock, Hospital, ExternalLink } from 'lucide-react';
import { useBlood } from '../context/BloodContext';
import { formatTimeIST } from '../utils/indiaFormat';

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectRequest: (requestId: string) => void;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  isOpen,
  onClose,
  onSelectRequest,
}) => {
  const { notifications, markAllNotificationsRead, dismissNotification, dataMode } = useBlood();

  if (!isOpen) return null;

  const scopedNotifications = notifications.filter((n) =>
    dataMode === 'live' ? n.dataSource === 'live' : n.dataSource !== 'live'
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="relative w-full max-w-lg bg-white rounded-xl shadow-xl border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-red-100 text-red-600 rounded-lg">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Emergency Broadcast Log</h3>
              <p className="text-xs text-slate-500">Live alerts dispatched to local donors</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {notifications.length > 0 && (
              <button
                onClick={markAllNotificationsRead}
                className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1 font-medium px-2 py-1 hover:bg-slate-200/60 rounded"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark read</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/50 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content list */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-2">
          {scopedNotifications.length === 0 ? (
            <div className="py-12 text-center text-slate-500 px-4">
              <Bell className="w-8 h-8 mx-auto text-slate-300 mb-2 stroke-[1.5]" />
              <p className="text-sm font-semibold text-slate-700">No active broadcast notifications</p>
              <p className="text-xs text-slate-400 mt-1">
                Dispatched emergency SOS alerts will appear here in real time.
              </p>
            </div>
          ) : (
            scopedNotifications.map((n) => (
              <div
                key={n.id}
                className={`p-3.5 rounded-lg transition-colors flex items-start justify-between gap-3 ${
                  n.read ? 'bg-white hover:bg-slate-50' : 'bg-red-50/50 hover:bg-red-50/80 border border-red-100/60'
                }`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs mb-1">
                    <span
                      className={`font-mono font-bold px-1.5 py-0.5 rounded text-white text-[10px] ${
                        n.urgency === 'Critical'
                          ? 'bg-red-600'
                          : n.urgency === 'Urgent'
                          ? 'bg-amber-600'
                          : 'bg-blue-600'
                      }`}
                    >
                      {n.bloodType} {n.urgency}
                    </span>
                    <span className="font-mono text-slate-400">{n.requestCode}</span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatTimeIST(n.timestamp)}
                    </span>
                  </div>

                  <p className="text-sm font-semibold text-slate-800">
                    Urgent request for {n.patientName} ({n.unitsNeeded} units {n.bloodType})
                  </p>

                  <p className="text-xs text-slate-600 flex items-center gap-1.5 mt-1">
                    <Hospital className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{n.hospitalName}</span>
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0 pt-1">
                  <button
                    onClick={() => {
                      onSelectRequest(n.requestId);
                      onClose();
                    }}
                    className="p-1.5 text-red-600 hover:bg-red-100 rounded-md transition-colors text-xs flex items-center gap-1 font-medium"
                    title="View Request"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => dismissNotification(n.id)}
                    className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
                    title="Dismiss"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
          <span>{scopedNotifications.length} alerts logged</span>
          <button
            onClick={onClose}
            className="px-3 py-1 bg-white border border-slate-200 text-slate-700 font-medium rounded hover:bg-slate-100"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
