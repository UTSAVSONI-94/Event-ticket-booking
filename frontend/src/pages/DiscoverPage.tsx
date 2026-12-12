import { ArrowRight, Drama, Mic, Music2, Trophy } from 'lucide-react'
import concert from '../assets/open-air-concert.jpg'
import { EmptyState } from '../components/Feedback'

const categories = [
  { label: 'Concerts', icon: Music2, color: 'bg-[#eeebff] text-[#5240b4]' },
  { label: 'Conferences', icon: Mic, color: 'bg-[#e8f0ff] text-[#2456a5]' },
  { label: 'Sports', icon: Trophy, color: 'bg-[#e7f4ed] text-[#216049]' },
  { label: 'Theatre', icon: Drama, color: 'bg-[#fff0e3] text-[#8b481e]' },
]

export function DiscoverPage() {
  return (
    <>
      <section className="hero" aria-labelledby="discovery-title">
        <div className="hero-copy">
          <h1 id="discovery-title">
            Find your <span>next event</span>
          </h1>
          <p>
            From live music to big games, discover experiences worth making time
            for.
          </p>
          <a
            className="button button--primary hero-action"
            href="#upcoming-events"
          >
            Browse events <ArrowRight size={17} aria-hidden="true" />
          </a>
        </div>
        <img
          className="hero-image"
          src={concert}
          alt="Audience at an open-air concert at dusk"
          width={1200}
          height={800}
          fetchPriority="high"
        />
      </section>

      <section className="mt-10 sm:mt-12" aria-labelledby="category-title">
        <h2 id="category-title" className="section-title">
          Explore by category
        </h2>
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          {categories.map(({ label, icon: Icon, color }) => (
            <li key={label} className="category-card">
              <span
                className={`grid size-10 shrink-0 place-items-center rounded-lg ${color}`}
              >
                <Icon size={19} aria-hidden="true" />
              </span>
              <span className="text-sm font-semibold">{label}</span>
            </li>
          ))}
        </ul>
      </section>

      <section
        className="mt-10 scroll-mt-5 sm:mt-12"
        id="upcoming-events"
        aria-labelledby="upcoming-title"
      >
        <h2 id="upcoming-title" className="section-title mb-4">
          Upcoming events
        </h2>
        <EmptyState
          title="No events to show yet"
          description="Upcoming events will appear here when the catalog is connected."
        />
      </section>
    </>
  )
}
