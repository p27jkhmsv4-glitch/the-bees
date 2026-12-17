// Pagina generica di sezione (Hobby, Volontariato, Personale): Bento che filtra in automatico
// note, liste, attività, link e traguardi collegati al tag della sezione. "Personale" aggiunge l'Habit Tracker.
import type { SectionKey } from '@/types'
import { PageHeader } from '@/components/ui'
import { useCol } from '@/store/store'
import { BookmarksPanel, MilestonesPanel, NotesPanel, TasksPanel, sectionTagId } from './panels'
import { HabitTracker } from './HabitTracker'

const META: Record<string, { title: string; subtitle: string }> = {
  hobby: { title: 'Hobby', subtitle: 'Passioni, idee e progetti per il tempo libero' },
  volontariato: { title: 'Volontariato', subtitle: 'Attività, turni e impegni con le associazioni' },
  personale: { title: 'Personale', subtitle: 'Obiettivi, abitudini e crescita personale' },
}

export default function SectionPage({ section }: { section: Exclude<SectionKey, 'universita'> }) {
  const meta = META[section]
  const notes = useCol('notes').filter((n) => n.tagIds.includes(sectionTagId(section)))
  return (
    <>
      <PageHeader title={meta.title} subtitle={`${meta.subtitle} · ${notes.length} tra note e liste`} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
        {section === 'personale' && <HabitTracker className="xl:col-span-4" />}
        <NotesPanel section={section} className="xl:col-span-2 xl:row-span-2" />
        <TasksPanel section={section} className="xl:col-span-2" />
        <MilestonesPanel section={section} className="xl:col-span-2" />
        <BookmarksPanel section={section} className="xl:col-span-4" />
      </div>
    </>
  )
}
