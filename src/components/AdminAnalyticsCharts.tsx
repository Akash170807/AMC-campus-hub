import React from 'react';

interface EventStat {
  id: number;
  title_en: string;
  max_seats: number;
  registered_count: number;
  status: string;
  category_name: string;
  attendance_count: number;
  live_registrations: number;
}

interface DeptStat {
  department: string;
  count: number;
}

interface AdminAnalyticsChartsProps {
  eventStats: EventStat[];
  deptStats: DeptStat[];
  upcomingCount: number;
  completedCount: number;
  totalAttendance: number;
  totalCertificates: number;
}

const PIE_COLORS = ['#0B1D3A', '#D98A16', '#2563EB', '#059669', '#7C3AED', '#DC2626', '#475569'];

export const AdminAnalyticsCharts: React.FC<AdminAnalyticsChartsProps> = ({
  eventStats,
  deptStats,
  upcomingCount,
  completedCount,
  totalAttendance,
  totalCertificates,
}) => {
  const topEvents = eventStats.slice(0, 7);
  const maxCap = Math.max(1, ...topEvents.map((e) => e.max_seats));
  const totalDeptStudents = Math.max(
    1,
    deptStats.reduce((s, d) => s + d.count, 0)
  );

  // Build SVG Donut slices for department distribution
  let cumulativeAngle = 0;
  const donutRadius = 64;
  const circumference = 2 * Math.PI * donutRadius;

  return (
    <div className="space-y-6">
      {/* Top summary row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Upcoming vs Completed</p>
          <p className="font-display text-2xl font-bold text-[#0B1D3A] mt-1 tabular-nums">
            {upcomingCount} / {completedCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Most Popular Event</p>
          <p className="font-display text-base font-bold text-[#0B1D3A] mt-1 truncate">
            {topEvents[0]?.title_en || '—'}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Verified Attendance</p>
          <p className="font-display text-2xl font-bold text-[#0B1D3A] mt-1 tabular-nums">
            {totalAttendance}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Certificates Issued</p>
          <p className="font-display text-2xl font-bold text-[#0B1D3A] mt-1 tabular-nums">
            {totalCertificates}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Horizontal Bar Chart: Event Registrations vs Capacity */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#0B1D3A]">
              Event-Wise Registrations vs Seat Capacity
            </h3>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0B1D3A]" />
                Registered
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-200" />
                Capacity
              </span>
            </div>
          </div>

          <div className="space-y-3.5 pt-1">
            {topEvents.map((ev) => {
              const capPct = Math.round((ev.max_seats / maxCap) * 100);
              const regPct = Math.round((ev.registered_count / maxCap) * 100);
              return (
                <div key={ev.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 truncate pr-3">{ev.title_en}</span>
                    <span className="font-mono text-slate-600 tabular-nums shrink-0">
                      {ev.registered_count}/{ev.max_seats}
                    </span>
                  </div>
                  <div className="relative h-5 bg-slate-50 rounded overflow-hidden">
                    <div
                      className="absolute inset-y-0 left-0 bg-slate-200 rounded"
                      style={{ width: `${capPct}%` }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 bg-[#0B1D3A] rounded transition-all"
                      style={{ width: `${regPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Pie / Donut Chart: Department-Wise Participation */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-[#0B1D3A]">
            Department-Wise Students
          </h3>

          {deptStats.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              Student department distribution appears once students sign up.
            </p>
          ) : (
            <div className="flex flex-col items-center gap-5">
              <svg viewBox="0 0 180 180" className="w-44 h-44 -rotate-90">
                {deptStats.map((d, idx) => {
                  const fraction = d.count / totalDeptStudents;
                  const dash = fraction * circumference;
                  const offset = -cumulativeAngle * circumference;
                  cumulativeAngle += fraction;
                  return (
                    <circle
                      key={d.department}
                      cx="90"
                      cy="90"
                      r={donutRadius}
                      fill="transparent"
                      stroke={PIE_COLORS[idx % PIE_COLORS.length]}
                      strokeWidth="26"
                      strokeDasharray={`${dash} ${circumference}`}
                      strokeDashoffset={offset}
                    />
                  );
                })}
              </svg>

              <div className="w-full space-y-1.5 text-xs">
                {deptStats.map((d, idx) => (
                  <div key={d.department} className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-slate-700">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                      />
                      {d.department}
                    </span>
                    <span className="font-mono font-semibold text-[#0B1D3A] tabular-nums">{d.count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Attendance Percentage Breakdown Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="font-display text-base font-bold text-[#0B1D3A]">
            Event Attendance & Registration Summary
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 font-semibold">Event</th>
                <th className="py-3 px-4 font-semibold">Category</th>
                <th className="py-3 px-4 font-semibold text-right">Booked</th>
                <th className="py-3 px-4 font-semibold text-right">Live QR Check-Ins</th>
                <th className="py-3 px-4 font-semibold text-right">Turnout %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {eventStats.map((ev) => {
                const denom = ev.live_registrations > 0 ? ev.live_registrations : ev.registered_count;
                const pct = denom > 0 ? Math.round((ev.attendance_count / denom) * 100) : 0;
                return (
                  <tr key={ev.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium text-[#0B1D3A]">{ev.title_en}</td>
                    <td className="py-3 px-4 text-slate-600">{ev.category_name}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {ev.registered_count}/{ev.max_seats}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{ev.attendance_count}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">{pct}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
