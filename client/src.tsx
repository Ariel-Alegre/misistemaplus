import {createRoot} from 'react-dom/client'
import {BrowserRouter,Route,Routes} from 'react-router-dom'
import {Store} from './store'
import {Shop} from '../packages/ui/shop'
import {branding} from './branding'
import './styles.css'
import './modals.css'
createRoot(document.getElementById('root')!).render(<BrowserRouter><Routes><Route path="/tienda/:slug" element={<Store/>}/><Route path="*" element={<Shop branding={branding}/>}/></Routes></BrowserRouter>)
