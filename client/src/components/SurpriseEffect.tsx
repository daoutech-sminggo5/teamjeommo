// 동점 발생 시 잠깐 표시되는 "놀람" 이펙트 오버레이.
interface SurpriseEffectProps {
  active: boolean;
}

export function SurpriseEffect({ active }: SurpriseEffectProps) {
  if (!active) return null;
  return (
    <div className="surprise-overlay" aria-hidden="true">
      <div className="surprise-flash" />
      <div className="surprise-content">
        <div className="surprise-emoji">😲</div>
        <div className="surprise-text">동점 발생!</div>
        <div className="surprise-sub">재투표를 진행합니다</div>
      </div>
      <span className="surprise-spark surprise-spark-1">❗</span>
      <span className="surprise-spark surprise-spark-2">💥</span>
      <span className="surprise-spark surprise-spark-3">❗</span>
      <span className="surprise-spark surprise-spark-4">💥</span>
    </div>
  );
}
