import { T } from "./t";

/** "12 tác phẩm" / "12 works", "1 work". */
export function WorkCount({ count }: { count: number }) {
  return <T vi={`${count} tác phẩm`} en={`${count} ${count === 1 ? "work" : "works"}`} />;
}
