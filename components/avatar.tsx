const TONES = 6;

/** A first initial on a colour that stays with the person */
export function Avatar({ name, id = name }: { name: string; id?: string }) {
  const tone = [...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % TONES;
  return <span className="avatar" data-tone={tone} aria-hidden="true">{name.charAt(0).toUpperCase()}</span>;
}

export function Avatars({ people, max = 6 }: { people: Array<{ id: string; name: string }>; max?: number }) {
  const rest = people.length - max;
  return (
    <span className="avatars" aria-hidden="true">
      {people.slice(0, max).map((person) => <Avatar key={person.id} name={person.name} id={person.id} />)}
      {rest > 0 ? <span className="avatar avatar-rest">+{rest}</span> : null}
    </span>
  );
}
