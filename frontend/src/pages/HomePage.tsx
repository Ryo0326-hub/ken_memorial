import { TributeWall } from "@/features/tributes/components/TributeWall";

export function HomePage() {
  return (
    <>
      <section className="hero-panel reveal">
        <h1>
          Dear Ken{" "}
          <a
            className="dear-ken-icon-link"
            href="https://icons8.com/"
            target="_blank"
            rel="noreferrer"
            aria-label="Paper airplane icon by Icons8"
          >
            <img
              src="/paper-airplane-icons8.png"
              alt=""
              className="dear-ken-icon"
              width="100"
              height="100"
            />
          </a>
        </h1>
      </section>

      <div id="home-tribute-wall" className="home-tribute-wall">
        <TributeWall />
      </div>
    </>
  );
}
