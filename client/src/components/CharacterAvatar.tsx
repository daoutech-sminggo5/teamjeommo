interface CharacterAvatarProps {
  n: number;
  name?: string;
  size?: number;
  dimmed?: boolean;
}

export function CharacterAvatar({ n, name, size = 72, dimmed = false }: CharacterAvatarProps) {
  return (
    <div className={`avatar${dimmed ? ' avatar-dimmed' : ''}`}>
      <div className="avatar-img-wrap" style={{ width: size, height: size }}>
        <img src={`/characters/${n}.png`} alt={name ? `${name} 캐릭터` : '캐릭터'} draggable={false} />
      </div>
      {name !== undefined && <span className="avatar-name">{name}</span>}
    </div>
  );
}
