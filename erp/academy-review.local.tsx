import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './src/index.css'
import AcademiaMorantePage from './src/pages/App/Academy/Index'
import { ACADEMY_MODULES } from './src/pages/App/Academy/data'
import { groupLessons } from './src/pages/App/Academy/academyCourse'
document.documentElement.classList.toggle('dark', new URLSearchParams(location.search).get('appearance') === 'dark')
window.academyData = ACADEMY_MODULES.flatMap(theme => groupLessons(theme).flatMap(({ lessons }) => {
  const available = lessons.filter(lesson => !lesson.inPreparation)
  const pages = available.length ? [available] : []
  for (const lesson of lessons) if (lesson.inPreparation) pages.push([lesson])
  return pages.map(topics => ({
    tema: theme.id,
    topico: topics[0].id,
    topicCount: topics.length,
    slides: topics.flatMap(t => t.slides.map(s => s.id)),
  }))
}))
createRoot(document.getElementById('root')!).render(<BrowserRouter><AcademiaMorantePage /></BrowserRouter>)
