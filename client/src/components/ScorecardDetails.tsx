import type { MatchScorecard } from '../types';

interface ScorecardDetailsProps {
  scorecard: MatchScorecard;
}

export function ScorecardDetails({ scorecard }: ScorecardDetailsProps) {
  return (
    <div className="space-y-4">
      {scorecard.innings.map((inn) => (
        <section
          key={inn.innings}
          className="overflow-hidden rounded-2xl border border-stadium-700/80 bg-stadium-900/90"
        >
          <div className="flex items-center justify-between border-b border-stadium-800 bg-stadium-850 px-4 py-3">
            <h3 className="font-display text-sm font-bold text-white">
              Innings {inn.innings}: {inn.battingTeam}
            </h3>
            <span className="font-display text-sm font-bold text-turf-400 tabular-nums">
              {inn.runs}/{inn.wickets} ({inn.overs})
            </span>
          </div>

          {/* Batting table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stadium-800 text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-2 font-semibold">Batter</th>
                  <th className="px-2 py-2 text-right font-semibold">R</th>
                  <th className="px-2 py-2 text-right font-semibold">B</th>
                  <th className="px-2 py-2 text-right font-semibold">4s</th>
                  <th className="px-2 py-2 text-right font-semibold">6s</th>
                  <th className="px-4 py-2 text-right font-semibold">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stadium-800/60 tabular-nums">
                {inn.batters.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-4 text-center text-slate-500">
                      Yet to bat
                    </td>
                  </tr>
                ) : (
                  inn.batters.map((b) => (
                    <tr key={b.name} className="hover:bg-stadium-850/50">
                      <td className="px-4 py-2">
                        <div className="font-semibold text-white">
                          {b.name}
                          {b.onStrike && <span className="ml-1 text-turf-400">*</span>}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {b.isOut ? b.dismissal : 'not out'}
                        </div>
                      </td>
                      <td className="px-2 py-2 text-right font-bold text-white">{b.runs}</td>
                      <td className="px-2 py-2 text-right text-slate-400">{b.balls}</td>
                      <td className="px-2 py-2 text-right text-slate-400">{b.fours}</td>
                      <td className="px-2 py-2 text-right text-slate-400">{b.sixes}</td>
                      <td className="px-4 py-2 text-right text-slate-300">
                        {b.strikeRate.toFixed(1)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Extras row */}
          <div className="flex items-center justify-between border-y border-stadium-800 bg-stadium-950/40 px-4 py-2 text-[11px] text-slate-400 tabular-nums">
            <span>Extras</span>
            <span>
              <strong className="text-white">{inn.extras.total}</strong> (wd{' '}
              {inn.extras.wides}, nb {inn.extras.noBalls}, b {inn.extras.byes}, lb{' '}
              {inn.extras.legByes})
            </span>
          </div>

          {/* Bowling table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stadium-800 text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-2 font-semibold">Bowler</th>
                  <th className="px-2 py-2 text-right font-semibold">O</th>
                  <th className="px-2 py-2 text-right font-semibold">R</th>
                  <th className="px-2 py-2 text-right font-semibold">W</th>
                  <th className="px-4 py-2 text-right font-semibold">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stadium-800/60 tabular-nums">
                {inn.bowlers.map((bw) => (
                  <tr key={bw.name} className="hover:bg-stadium-850/50">
                    <td className="px-4 py-2 font-semibold text-white">
                      {bw.name}
                      {bw.isCurrent && (
                        <span className="ml-1 text-[10px] text-turf-400">●</span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right text-slate-300">{bw.overs}</td>
                    <td className="px-2 py-2 text-right text-slate-300">{bw.runsConceded}</td>
                    <td className="px-2 py-2 text-right font-bold text-turf-400">
                      {bw.wickets}
                    </td>
                    <td className="px-4 py-2 text-right text-slate-300">
                      {bw.economy.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Fall of wickets */}
          {inn.fallOfWickets.length > 0 && (
            <div className="border-t border-stadium-800 px-4 py-2.5 text-[11px] text-slate-400">
              <span className="font-semibold text-slate-300">Fall of wickets: </span>
              {inn.fallOfWickets
                .map((f) => `${f.wicketNumber}-${f.runs} (${f.player}, ${f.overs})`)
                .join(' · ')}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
