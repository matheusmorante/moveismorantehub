import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './src/index.css'
import AcademiaMorantePage from './src/pages/App/Academy/Index'
import { ACADEMY_MODULES } from './src/pages/App/Academy/data'
import { groupLessons } from './src/pages/App/Academy/academyCourse'
document.documentElement.classList.toggle('dark', new URLSearchParams(location.search).get('appearance') === 'dark')
window.academyData = ACADEMY_MODULES.flatMap(theme => groupLessons(theme).map(({ lessons }) => ({
  tema: theme.id,
  topico: lessons[0].id,
  topicCount: lessons.length,
  slides: lessons.flatMap(t => t.slides.map(s => s.id)),
})))
createRoot(document.getElementById('root')!).render(<BrowserRouter><AcademiaMorantePage /></BrowserRouter>)
