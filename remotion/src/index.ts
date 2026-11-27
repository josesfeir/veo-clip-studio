import { registerRoot } from "remotion";
import { Goal } from "./templates/goal/Goal";
import { Highlight } from "./templates/highlight/Highlight";
import { Save } from "./templates/save/Save";

registerRoot(Goal);
registerRoot(Highlight);
registerRoot(Save);

export { Goal, Highlight, Save };
