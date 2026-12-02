import Header from './Header'
import Footer from './Footer'
import Sidebar from './SideBar'
import OverdueBanner from './OverdueBanner'
const Template = ({page="accueil", children, userT}) => <><Header Page={page}/>
<OverdueBanner/>
<div className="childrenwrapper"><Sidebar userT={userT}/>{children}</div>
            <Footer/></>

export default Template