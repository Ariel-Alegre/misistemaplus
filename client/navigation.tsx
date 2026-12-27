import {useState,type ReactNode} from 'react'
import {Avatar,Button,Dropdown,Menu,Switch} from 'antd'
import {DownOutlined,LogoutOutlined,MenuOutlined,MoonOutlined,SunOutlined,UserOutlined} from '@ant-design/icons'
import type {MenuProps} from 'antd'

const groups=[
 {label:'Comercial',pages:['Ventas','Permutas','Reservas','Caja']},
 {label:'Gestión',pages:['Inventario','Clientes','Proveedores','Reparaciones','Garantías']},
 {label:'Administración',pages:['Reportes','Empleados','Catálogo']}
]
export function Navigation({pages,page,go,icons,logo}:{pages:string[],page:string,go:(key:string)=>void,icons:Record<string,ReactNode>,logo:ReactNode}){
 const item=(key:string)=>({key,icon:icons[key],label:key})
 const items:MenuProps['items']=[item('Inicio'),...groups.map(group=>({
 type:'group' as const,key:group.label,label:group.label,children:group.pages.filter(key=>pages.includes(key)).map(item)
 })).filter(group=>group.children.length)]
 return <nav className="client-nav" aria-label="Secciones del negocio">
 <button className="nav-brand" onClick={()=>go('Inicio')} aria-label="Ir al inicio">{logo}</button>
 <Menu mode="inline" selectedKeys={[page]} items={items} onClick={({key})=>go(key)}/>
 </nav>
}
type HeaderProps={email?:string,role:string,dark:boolean,setDark:(value:boolean)=>void,account:()=>void,logout:()=>void,menu:()=>void,wide:boolean,logo:ReactNode}
export function Header({email,role,dark,setDark,account,logout,menu,wide,logo}:HeaderProps){
 const [open,setOpen]=useState(false)
 const initial=email?.trim().charAt(0).toUpperCase()
 const avatar=<Avatar size={38} icon={initial?undefined:<UserOutlined/>}>{initial}</Avatar>
 const items:MenuProps['items']=[
 {key:'profile',type:'group',label:<div className="profile-details">{avatar}<div><strong>{email||'Mi cuenta'}</strong><small>{role.charAt(0)+role.slice(1).toLowerCase()}</small></div></div>},
 {type:'divider'},
 {key:'account',label:'Mi cuenta',icon:<UserOutlined/>},
 {key:'theme',icon:dark?<MoonOutlined/>:<SunOutlined/>,label:<div className="theme-row"><span>{dark?'Modo oscuro':'Modo claro'}</span>
 <Switch aria-label="Modo oscuro" checked={dark} onClick={(_,event)=>event.stopPropagation()} onChange={setDark}/></div>},
 {type:'divider'},
 {key:'logout',label:'Cerrar sesión',icon:<LogoutOutlined/>,danger:true}
 ]
 return <header className="client-topbar">
 {!wide&&<><Button type="text" icon={<MenuOutlined/>} aria-label="Menú" onClick={menu}/>{logo}</>}
 <Dropdown trigger={['click']} open={open} onOpenChange={setOpen} placement="bottomRight" overlayClassName="account-menu"
 menu={{items,selectable:false,onClick:({key})=>{
 if(key==='theme'){setDark(!dark);return}
 setOpen(false)
 if(key==='account')account()
 if(key==='logout')logout()
 }}}>
 <button type="button" aria-label="Menú de cuenta" aria-expanded={open} aria-haspopup="menu" className="avatar-trigger">
 {avatar}<DownOutlined/>
 </button>
 </Dropdown>
 </header>
}
