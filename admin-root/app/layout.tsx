import {ReactNode} from 'react'
export default function Layout({children}:{children:ReactNode}){
 return <html lang="es"><body style={{margin:0,background:'#f3f6fc'}}>{children}</body></html>
}
