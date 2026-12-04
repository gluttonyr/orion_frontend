import { useState } from "react";
import { getUploadUrl } from "../lib/api";
import type { AboutTeamMember } from "../lib/admin-service";
import "../about-team.css";

const initials = (name: string) => name.split(/\s+/).filter(Boolean).map((part) => part[0]).slice(0, 2).join("").toUpperCase();

/**
 * Portrait rond : les initiales tiennent la place, puis la photo apparaît d'un coup une fois
 * entièrement chargée. Les fichiers envoyés par l'admin peuvent être lourds ; ainsi on ne voit
 * jamais une image qui se dessine par morceaux.
 */
function TeamPortrait({ member }: { member: AboutTeamMember }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div className={`team-portrait ${loaded ? "is-loaded" : ""}`}>
      <span className="team-portrait-initials" aria-hidden="true">{initials(member.name)}</span>
      {member.photo && !failed ? (
        <img
          src={getUploadUrl(member.photo)}
          alt={`Portrait de ${member.name}`}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      ) : null}
    </div>
  );
}

/** Membre : portrait rond, rôle sur étiquette, nom, biographie en paragraphes (la suite se déplie). */
function TeamMember({ member }: { member: AboutTeamMember }) {
  const [expanded, setExpanded] = useState(false);
  const paragraphs = (member.bio ?? "").split(/\n\s*\n|\r\n\s*\r\n/).map((part) => part.trim()).filter(Boolean);
  const [first, ...rest] = paragraphs;
  return (
    <article className="team-member">
      <TeamPortrait member={member} />
      <div className="team-member-copy">
        {member.role ? <span className="market-tag team-member-role">{member.role}</span> : null}
        <h3>{member.name}</h3>
        {first ? <p className="team-member-lead">{first}</p> : null}
        {expanded ? rest.map((paragraph) => <p key={paragraph}>{paragraph}</p>) : null}
        {rest.length ? (
          <button type="button" className="team-member-more" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>
            {expanded ? "Réduire" : "Lire la suite"}
          </button>
        ) : null}
      </div>
    </article>
  );
}

export function AboutTeam({ team }: { team: AboutTeamMember[] }) {
  return (
    <section className="team-section" aria-labelledby="team-title">
      <div className="team-section-inner">
        <header className="team-heading">
          <h2 id="team-title">Les personnes derrière Orion</h2>
          <p>Celles et ceux qui imaginent, construisent et font grandir ORION au quotidien.</p>
        </header>
        {team.length ? (
          <div className="team-members">
            {team.map((member) => <TeamMember key={member.id} member={member} />)}
          </div>
        ) : (
          <p className="team-empty">ORION se construit progressivement avec sa communauté. Les profils de l’équipe seront présentés ici au fur et à mesure.</p>
        )}
      </div>
    </section>
  );
}
