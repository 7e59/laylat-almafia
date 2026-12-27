import React from 'react';
import { BallotIcon, CloseIcon, MoonIcon, SunIcon } from '../icons/Icons';
import { ModalPortal } from './ModalPortal';

interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
}

const STEPS = [
  {
    num: '1',
    title: 'الليل — التحركات السرية',
    desc: 'تنام المدينة، ويستيقظ أصحاب الأدوار واحداً تلو الآخر: المافيا تختار ضحيتها، الطبيب يحمي لاعباً، والمحقق يفحص المشتبه به.',
    icon: MoonIcon,
  },
  {
    num: '2',
    title: 'النهار — الإعلان والنقاش',
    desc: 'تستيقظ المدينة ويُعلن من سقط في الليل. يتناقش الأحياء لكشف التناقضات وتحديد المشتبه بهم قبل انتهاء الوقت.',
    icon: SunIcon,
  },
  {
    num: '3',
    title: 'التصويت — الحسم والفوز',
    desc: 'يصوّت الجميع لإقصاء المشتبه به. يفوز المواطنون بإقصاء كل المافيا، وتفوز المافيا عندما يتساوى عددها مع بقية اللاعبين.',
    icon: BallotIcon,
  },
];

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({ open, onClose }) => {
  return (
    <ModalPortal open={open} onClose={onClose} labelledBy="how-to-play-title">
      <div className="row-between">
        <h2 id="how-to-play-title" className="heading-lg" style={{ fontSize: 19 }}>
          كيف تلعب في 15 ثانية؟
        </h2>
        <button
          type="button"
          className="icon-btn"
          onClick={onClose}
          aria-label="إغلاق"
        >
          <CloseIcon size={18} />
        </button>
      </div>

      <div className="stack-xs">
        {STEPS.map((step) => {
          const Icon = step.icon;
          return (
            <div key={step.num} className="surface-card stack-xs" style={{ padding: 14 }}>
              <div className="row-center" style={{ gap: 10 }}>
                <div
                  className="role-crest-box"
                  style={{ width: 34, height: 34, borderRadius: 8, flexShrink: 0 }}
                >
                  <Icon size={17} />
                </div>
                <span style={{ fontWeight: 600, fontSize: 15 }}>{step.title}</span>
              </div>
              <p className="text-secondary" style={{ margin: 0, fontSize: 13, lineHeight: 1.6 }}>
                {step.desc}
              </p>
            </div>
          );
        })}
      </div>

      <button type="button" className="btn btn-primary btn-full" onClick={onClose}>
        فهمت، لنبدأ اللعب
      </button>
    </ModalPortal>
  );
};
