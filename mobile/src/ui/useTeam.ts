import { useTeamQuery } from "../store/api";
import { useAppSelector } from "../store/store";

const ORDER = ["MEMBER", "OFFICER", "LEADER"];

/** The signed-in member's team. Only used under the tabs layout, which guarantees a session with a team. */
export function useTeam() {
  const teamId = useAppSelector((s) => s.session.teamId)!;
  const user = useAppSelector((s) => s.session.user)!;
  const { data: team } = useTeamQuery(teamId);
  const role = team?.myRole ?? "MEMBER";
  return {
    teamId,
    user,
    team,
    me: team?.myMembershipId ?? 0,
    role,
    can: (min: "MEMBER" | "OFFICER" | "LEADER") => ORDER.indexOf(role) >= ORDER.indexOf(min),
  };
}
