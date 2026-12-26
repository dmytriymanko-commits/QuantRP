/** The four parts of the server's rules, in the order the owner named them. A topic goes to one by its title. */
export const PARTS = ["general", "crime", "state", "other"];
const CRIME = /крайм|кримін|банд|мафі|опг|оргзлочин|гетто|гето|пограб|викраден|викрад|угон|рейд|капт|заручник|полон|терор|теракт|нарко|нелегал|крадіж|вбивств/i;
const STATE = /держ|фракц|силов|поліц|полісмен|шериф|армі|нацгвард|національн|лікар|медик|медиц|уряд|губернатор|прокур|суд[іу]?(?![\p{L}])|адвокат|(?<![\p{L}\d])(?:lspd|bcsd|lssd|sahp|fib|ems|usss|gov|ng|sang|doc|doj)(?![\p{L}\d])/iu;
/** When a title names both sides, the one it names first decides. */
export function partOf(title) {
  const [crime, state] = [CRIME, STATE].map((words) => title.search(words)).map((n) => n < 0 ? Infinity : n);
  return crime < state ? "crime" : state < Infinity ? "state" : /загальн|основн/i.test(title) ? "general" : "other";
}
