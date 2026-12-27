import {ReactNode} from 'react'
import './panel.css'
export const metadata={title:'MiSistemaPlus · Administración',icons:{icon:'/misistemaplus.png'}}
export default function Layout({children}:{children:ReactNode}){
 return <html lang="es"><body>{children}</body></html>
}
