import {BookOpen} from "lucide-react";
import {Link} from "@tanstack/react-router";
import {GAME_RULES} from "@/lib/gameRules";
/** A lightweight native disclosure, no game reset or state change. */
export function QuickGameGuide({game}:{game:string}){
 const rule=Object.hasOwn(GAME_RULES,game)?GAME_RULES[game]:undefined;
 if(!rule)return null;
 return <details className="mt-4 rounded-xl border border-border bg-surface/60 p-3">
  <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold"><BookOpen className="size-4 text-primary" aria-hidden/> How to play · {rule.goal}</summary>
  <p className="mt-2 text-xs text-muted-foreground">{rule.players}</p>
  <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">{rule.steps.map(step=><li key={step}>{step}</li>)}</ol>
  <p className="mt-3 text-xs text-muted-foreground">{rule.scoring}</p>
  <Link to="/arcade/rules" hash={game} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-primary">All game guides</Link>
 </details>;
}
