import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/index.css'
import '../styles.css'
import { viaMcp } from '../mcp/bridge'
import { MotionApp } from './App'

if (viaMcp()) void import('../mcp/motion').then((m) => m.start())
createRoot(document.getElementById('root')!).render(<MotionApp />)
