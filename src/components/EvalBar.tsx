import type { EngineScore } from '@/types';
import { evalToWinProbability, scoreToText } from '@/utils/chessEngine';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';

interface EvalBarProps {
  score: EngineScore;
  orientation?: 'w' | 'b';
}

export function EvalBar({ score, orientation = 'w' }: EvalBarProps) {
  const { language } = useLanguage();
  const { theme } = useTheme();
  const whitePct = Math.max(3, Math.min(97, evalToWinProbability(score) * 100));
  const height = orientation === 'w' ? whitePct : 100 - whitePct;
  const text = scoreToText(score, language);
  const whiteLeads = score.mate !== undefined ? score.mate >= 0 : score.cp >= 0;
  // Score sits on the leading side, with ink contrasting that side of the bar.
  const labelAtTop = orientation === 'b' ? whiteLeads : !whiteLeads;
  const lightInk = theme === 'light' ? '#3a3d38' : '#ececea';
  const darkInk = theme === 'light' ? '#f5f6f2' : '#141416';
  const labelInk = labelAtTop ? (orientation === 'w' ? lightInk : darkInk) : (orientation === 'w' ? darkInk : lightInk);

  return (
    <div className="eval-track flex flex-col justify-between items-center py-1.5 select-none">
      <span className="mono text-[11px] font-bold leading-none" style={{ color: labelAtTop ? labelInk : 'transparent' }}>
        {labelAtTop ? text : '0.0'}
      </span>
      <div className="relative flex-1 w-full my-1 overflow-hidden">
        <div
          className="eval-white"
          style={{
            bottom: orientation === 'w' ? 0 : `${100 - height}%`,
            height: `${height}%`,
          }}
        />
        <div className="eval-tick" style={{ top: '50%' }} />
      </div>
      <span className="mono text-[11px] font-bold leading-none" style={{ color: !labelAtTop ? labelInk : 'transparent' }}>
        {!labelAtTop ? text : '0.0'}
      </span>
    </div>
  );
}
