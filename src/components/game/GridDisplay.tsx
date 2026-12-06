import { Shirt } from "lucide-react";

/** A decorative tabletop view of the nine-square sports grid. */
export function GridDisplay() {
  return (
    <div className="grid-display" aria-hidden="true">
      <div className="display-pitch">
        {[7, null, 11, null, 9, null, 3, null, 10].map((number, index) => (
          <span className="display-pocket" key={index}>
            {number && (
              <span className={number === 9 ? "kit kit-gold" : "kit"}>
                <Shirt strokeWidth={1} />
                <b>{number}</b>
              </span>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}
