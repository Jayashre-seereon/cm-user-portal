import { Layout } from "antd";
import { Outlet } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";
import WebsiteFooter from "./WebsiteFooter";
import WebsiteNavbar from "./WebsiteNavbar";
import CareerBeeLauncher from "../careerBee/CareerBeeLauncher";
import FloatingContactActions from "./FloatingContactActions";

const { Content } = Layout;

export default function WebsiteLayout() {
  // Pages are re-created when another account is opened (Switch account), so no page keeps
  // the previous account's data in its own state.
  const accountKey = useAuthStore((state) => String(state.user?.id ?? state.user?._id ?? "guest"));
  return (
    <Layout className="app-shell min-h-screen !bg-transparent">
      <WebsiteNavbar />
      <Content className="px-3 py-4 md:px-6 md:py-6">
        <div key={accountKey} className="mx-auto max-w-[1280px]">
          <Outlet />
        </div>
      </Content>
      <WebsiteFooter />
      <CareerBeeLauncher />
      <FloatingContactActions />
    </Layout>
  );
}
