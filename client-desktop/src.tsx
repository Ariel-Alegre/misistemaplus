import {createRoot} from 'react-dom/client'
import {HashRouter} from 'react-router-dom'
import {Shop} from '../packages/ui/shop'
createRoot(document.getElementById('root')!).render(<HashRouter><Shop/></HashRouter>)
