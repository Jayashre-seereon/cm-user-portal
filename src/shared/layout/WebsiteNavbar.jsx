import {
  AppstoreOutlined,
  BellOutlined,
  BookOutlined,
  BulbOutlined,
  CreditCardOutlined,
  DownOutlined,
  FundProjectionScreenOutlined,
  GlobalOutlined,
  HomeOutlined,
  MenuOutlined,
  LogoutOutlined,
  NotificationOutlined,
  QuestionCircleOutlined,
  ReadOutlined,
  SearchOutlined,
  SettingOutlined,
  SwapOutlined,
  TeamOutlined,
  TrophyOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { Avatar, Badge, Button, Divider, Drawer, Dropdown, Popover, Space, Typography, message } from "antd";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { getApiErrorMessage, getSwitchAccounts, logoutUser, switchAccount } from "../../api/authApi";
import { AccountPickerModal } from "../../features/auth/components/AccountPickerModal";
import { checkModuleAccess } from "../../api/moduleAccessApi";
import { UnlockRedirectModal } from "../../features/portal/components/portalPageShared";
import { useAppState } from "../../state/AppStateContext";
import { buildDashboardModules } from "../../utils/dashboard";
import { getDisplayName, mapApiUserToProfile } from "../../utils/auth";
import { useAuthStore } from "../../store/authStore";
import BrandMark from "../branding/BrandMark";
import GlobalSearchBar from "./GlobalSearchBar";

const moduleItems = [
  { key: "/app/library", icon: <BookOutlined />, label: "Career Archive" },
  { key: "/app/assessment", icon: <FundProjectionScreenOutlined />, label: "Career Psychometric Assessment" },
  { key: "/app/learn", icon: <ReadOutlined />, label: "Career & Personality Videos" },
  { key: "/app/entrance-exam", icon: <BulbOutlined />, label: "Entrance Exam" },
  { key: "/app/book-mentor", icon: <TeamOutlined />, label: "Book Your Mentor" },
  { key: "/app/scholarships", icon: <TrophyOutlined />, label: "Scholarships" },
  { key: "/app/institutes", icon: <AppstoreOutlined />, label: "Institutes" },
  { key: "/app/newsletter", icon: <NotificationOutlined />, label: "Career Insights" },
  { key: "/app/abroad", icon: <GlobalOutlined />, label: "Study Abroad" },
  { key: "/app/subscription", icon: <CreditCardOutlined />, label: "Subscriptions" },
  { key: "/app/quiz", icon: <QuestionCircleOutlined />, label: "Quiz" },
];

export default function WebsiteNavbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [lockedModule, setLockedModule] = useState(null);
  const { unreadNotificationsCount, userProfile, logout, notifications, dashboardData, markNotificationsAsRead, saveUserProfile, setProfileIncomplete } = useAppState();
  const authUser = useAuthStore((state) => state.user);
  const [switchChoice, setSwitchChoice] = useState(null);
  const [loadingSwitch, setLoadingSwitch] = useState(false);
  const previewNotifications = (notifications || []).slice(0, 3);

  const moduleMenu = {
    items: moduleItems.map((item) => ({ key: item.key, icon: item.icon, label: item.label })),
    selectedKeys: [location.pathname],
    onClick: ({ key }) => handleModuleNavClick(key),
    className: "!grid !grid-cols-1 !gap-0 !w-[min(88vw,320px)] !min-w-0 !rounded-2xl !p-1.5 !shadow-lg sm:!grid-cols-2 sm:!w-[360px]",
  };

  const profileMenuItems = [
    { key: "profile", icon: <UserOutlined />, label: "Profile" },
    { key: "settings", icon: <SettingOutlined />, label: "Settings" },
    { key: "switch-account", icon: <SwapOutlined />, label: "Switch account" },
    { key: "logout", icon: <LogoutOutlined />, label: "Logout", danger: true },
  ];

  // "Switch account": the same accounts as the login popup; picking one opens it.
  async function openSwitchAccount() {
    if (loadingSwitch) return;
    if (!useAuthStore.getState().switchToken) {
      message.info({ content: "Switch account works when your email or mobile number is used by more than one account. Log out and log in again with that email / mobile (or Mobile OTP) to see all your accounts here.", duration: 6 });
      return;
    }
    try {
      setLoadingSwitch(true);
      const response = await getSwitchAccounts(useAuthStore.getState().switchToken);
      const accounts = response?.accounts || [];
      if (!accounts.some((account) => !account.current)) {
        message.info("There is no other account to switch to.");
        return;
      }
      setSwitchChoice({ accounts });
    } catch (error) {
      message.error(getApiErrorMessage(error, "Could not load your accounts."));
      // Switching expired (or the other accounts changed password): hide the option until next login.
      if (error?.response?.status === 400) useAuthStore.getState().setSwitchToken("");
    } finally {
      setLoadingSwitch(false);
    }
  }

  // Same steps as a login: the new account's session, profile and dashboard.
  function finishSwitch(response) {
    setSwitchChoice(null);
    useAuthStore.getState().setAuthSession({
      accessToken: response.accessToken || "",
      refreshToken: response.refreshToken || "",
      user: response.user || null,
      switchToken: response.switchToken || "",
    });
    const profile = mapApiUserToProfile(response.user);
    if (profile) saveUserProfile(profile);
    setProfileIncomplete(Boolean(response?.profileIncomplete));
    navigate("/app/dashboard", { replace: true });
    message.success(`Switched to ${getDisplayName(profile, response.user)}`);
  }

  async function handleMobileMenuClick(key) {
    setMobileMenuOpen(false);
    if (key === "home") navigate("/app/dashboard");
    else if (key.startsWith("/app/")) await handleModuleNavClick(key);
    else if (key === "profile") navigate("/app/profile");
    else if (key === "settings") navigate("/app/settings");
    else if (key === "switch-account") openSwitchAccount();
    else if (key === "logout") {
      try {
        await logoutUser();
      } catch {
        // Fall back to local logout even if the backend logout fails.
      } finally {
        logout();
        navigate("/auth-entry", { replace: true });
      }
    }
  }

  async function handleModuleNavClick(routePath) {
    const curated = buildDashboardModules(dashboardData?.modules || []);
    const matchedModule = curated.find((card) => card.route === routePath);

    // The assessment page handles its own lock state (past reports + "buy a plan to
    // (re)take"), so open it even when the test is locked.
    if (!matchedModule?.id || routePath === "/app/assessment") {
      navigate(routePath, matchedModule?.id ? { state: { moduleId: matchedModule.id } } : undefined);
      return;
    }

    try {
      const response = await checkModuleAccess(matchedModule.id);

      if (!response?.allowed) {
        setLockedModule({
          title: matchedModule.title,
          message: response?.message,
        });
        return;
      }

      navigate(routePath, {
        state: {
          accessStatus: response.mode,
          moduleId: matchedModule.id,
        },
      });
    } catch (err) {
      console.error(err);
      navigate(routePath);
    }
  }

  const notificationOverlay = (
    <div className="w-[300px]">
      <div className="mb-3 flex items-center justify-between">
        <Typography.Text className="!text-[14px] !font-semibold !text-ink">
          Notifications
        </Typography.Text>
        <div className="flex items-center gap-2">
          <Badge count={unreadNotificationsCount} size="small" />
          <button
            type="button"
            className="text-[11px] text-[#9b8f97] transition-colors hover:text-brand disabled:cursor-default disabled:opacity-50 disabled:hover:text-[#9b8f97]"
            disabled={!unreadNotificationsCount}
            onClick={() => markNotificationsAsRead()}
          >
            Mark all read
          </button>
        </div>
      </div>

      <Space direction="vertical" size={8} className="!w-full">
        {previewNotifications.map((item) => (
          <div
            key={item.id}
            role="button"
            tabIndex={0}
            onClick={() => markNotificationsAsRead([item.id])}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") markNotificationsAsRead([item.id]);
            }}
            className={`cursor-pointer rounded-xl border px-3 py-2.5 transition-colors ${
              item.unread
                ? "border-[#f2d1c7] bg-[#fff7f4] hover:bg-[#fef0eb]"
                : "border-[#efe3de] bg-white hover:bg-[#faf5f3]"
            }`}
          >
            <div className="mb-1 flex items-start justify-between gap-3">
              <Typography.Text className="!text-[13px] !font-semibold !text-ink">
                {item.title}
              </Typography.Text>
              {item.unread ? <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#9a2119]" /> : null}
            </div>
            <Typography.Paragraph className="!mb-1 !text-[12px] !leading-5 !text-[#6f6570]">
              {item.message}
            </Typography.Paragraph>
            <Typography.Text className="!text-[11px] !text-[#9b8f97]">
              {item.time}
            </Typography.Text>
          </div>
        ))}
      </Space>

      <Divider className="!my-3" />
      <div className="flex items-center justify-between">
        <Button
          type="link"
          className="!h-auto !p-0 !text-[13px] !font-semibold !text-brand"
          onClick={() => {
            setNotificationsOpen(false);
            navigate("/app/notifications");
          }}
        >
          View all {"->"}
        </Button>
      </div>
    </div>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-[#eaded9] bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-[1280px] px-3 md:px-6">
          <div className="flex min-h-14 items-center justify-between gap-1.5 py-2 sm:gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-3 md:gap-5">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#eaded9] bg-white text-[#33252d] sm:hidden"
                aria-label="Open navigation menu"
                title="Menu"
              >
                <MenuOutlined />
              </button>

            <Link to="/app/dashboard" className="shrink-0">
              <span className="[&_img]:!h-9 [&_img]:!max-w-[104px] sm:[&_img]:!h-10 sm:[&_img]:!max-w-[120px] md:[&_img]:!h-14 md:[&_img]:!max-w-[190px]"><BrandMark /></span>
            </Link>

            <nav className="hidden min-w-0 flex-1 sm:block">
              <div className="flex items-center gap-1 whitespace-nowrap">
                <Link
                  to="/app/dashboard"
                  className={`hidden shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[14px] font-medium transition-colors md:flex ${
                    location.pathname === "/app/dashboard"
                      ? "bg-[#fdf0ed] text-brand"
                      : "text-[#4b3d47] hover:bg-[#faf4f2] hover:text-brand"
                  }`}
                >
                  <HomeOutlined className="text-[13px]" />
                  Home
                </Link>

                <Dropdown menu={moduleMenu} trigger={["click", "hover"]}>
                  <button
                    type="button"
                    className={`flex shrink-0 items-center gap-1 rounded-lg px-1.5 py-1.5 text-[12px] font-semibold transition-colors sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-[14px] ${
                      moduleItems.some((item) => item.key === location.pathname)
                        ? "bg-[#fdf0ed] text-brand"
                        : "text-[#4b3d47] hover:bg-[#faf4f2] hover:text-brand"
                    }`}
                  >
                    <AppstoreOutlined className="text-[11px] sm:text-[13px]" />
                    <span className="hidden sm:inline">Modules</span>
                    <DownOutlined className="text-[11px] opacity-60" />
                  </button>
                </Dropdown>
              </div>
            </nav>

            {/* Desktop Global Search Bar */}
            <div className="relative hidden min-w-[260px] max-w-[420px] flex-1 lg:block">
              <GlobalSearchBar />
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5 sm:gap-2">
            {/* Mobile Search Toggle */}
            <button
              type="button"
              onClick={() => setMobileSearchOpen((prev) => !prev)}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#eaded9] bg-[#faf4f2] text-[#9a2119] transition hover:border-[#d8b4ad] sm:h-8 sm:w-8 lg:hidden"
              title="Search"
            >
              <SearchOutlined className="text-[14px]" />
            </button>

            {/* Switch account: always shown; without other accounts from this login it explains how to get them. */}
            <Button
                onClick={openSwitchAccount}
                loading={loadingSwitch}
                icon={<SwapOutlined />}
                title="Switch account"
                className="!flex !h-7 !items-center !justify-center !gap-1 !rounded-lg !border-[#9a2119] !bg-[#faf4f2] !px-2 !text-[12px] !font-semibold !text-[#9a2119] hover:!border-[#d8b4ad] hover:!text-brand sm:!h-8"
              >
                <span className="hidden md:inline">Switch account</span>
              </Button>

            <Popover
              trigger="click"
              placement="bottomRight"
              open={notificationsOpen}
              onOpenChange={setNotificationsOpen}
              content={notificationOverlay}
              overlayInnerStyle={{ borderRadius: 16, padding: 16 }}
            >
              <Badge count={unreadNotificationsCount} size="small" offset={[-2, 2]}>
                <Button
                  className="!flex !h-7 !w-7 !items-center !justify-center !rounded-lg !border-[#9a2119] !bg-[#faf4f2] !text-[#9a2119] hover:!border-[#d8b4ad] hover:!text-brand sm:!h-8 sm:!w-8"
                  icon={<BellOutlined />}
                />
              </Badge>
            </Popover>

            <div className="mx-1 hidden h-5 w-px bg-[#eaded9] md:block" />

            <Dropdown
              menu={{
                items: profileMenuItems,
                onClick: async ({ key }) => {
                  if (key === "profile") navigate("/app/profile");
                  if (key === "settings") navigate("/app/settings");
                  if (key === "switch-account") openSwitchAccount();
                  if (key === "logout") {
                    try {
                      await logoutUser();
                    } catch {
                      // Fall back to local logout even if the backend logout fails.
                    } finally {
                      logout();
                      navigate("/auth-entry", { replace: true });
                    }
                  }
                },
              }}
              trigger={["click"]}
              placement="bottomRight"
            >
              <button type="button" className="hidden items-center gap-1 px-0.5 py-1 sm:flex sm:gap-2 sm:px-1">
                <Avatar
                  size={26}
                  icon={<UserOutlined />}
                  style={{ backgroundColor: "#9a2119", borderRadius: 6 }}
                />
                <span className="hidden text-[13px] font-medium text-[#2e1f28] md:inline">
                  {getDisplayName(userProfile, authUser)}
                </span>
                <DownOutlined className="text-[11px] text-[#9b8f97]" />
              </button>
            </Dropdown>

          </div>
        </div>

        {/* Mobile Search Bar Dropdown */}
        {mobileSearchOpen && (
          <div className="border-t border-[#eaded9] py-2 lg:hidden">
            <GlobalSearchBar />
          </div>
        )}
      </div>

      <Drawer
        title={<span className="text-[#33252d]">Navigation</span>}
        placement="left"
        width={280}
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        className="sm:!hidden"
        styles={{ body: { padding: "8px 12px" }, header: { padding: "12px 16px" } }}
      >
        <div className="flex h-full flex-col overflow-y-auto pb-2">
          <button onClick={() => handleMobileMenuClick("home")} className={`flex min-h-8 items-center gap-2 rounded px-2 text-left text-[13px] ${location.pathname === "/app/dashboard" ? "bg-[#fff2ee] text-[#9a2119]" : "text-[#33252d]"}`}>
            <HomeOutlined /> Home
          </button>
          <div className="px-2 pb-1 pt-2 text-[12px] text-[#8b8086]">Modules</div>
          {moduleItems.map((item) => (
            <button key={item.key} onClick={() => handleMobileMenuClick(item.key)} className={`flex min-h-8 items-center gap-2 rounded px-2 text-left text-[12px] ${location.pathname === item.key ? "bg-[#fff2ee] text-[#9a2119]" : "text-[#33252d]"}`}>
              <span className="w-3 shrink-0">{item.icon}</span><span>{item.label}</span>
            </button>
          ))}
          <Divider className="!my-2" />
          {profileMenuItems.map((item) => (
            <button key={item.key} onClick={() => handleMobileMenuClick(item.key)} className={`flex min-h-8 items-center gap-2 rounded px-2 text-left text-[12px] ${item.key === "logout" ? "text-[#d43832]" : "text-[#33252d]"}`}>
              <span className="w-3 shrink-0">{item.icon}</span><span>{item.label}</span>
            </button>
          ))}
        </div>
      </Drawer>

      <AccountPickerModal
        choice={switchChoice}
        title="Switch account"
        description="Choose the account you want to use. You don't need to log in again."
        onSelect={(account) => switchAccount(useAuthStore.getState().switchToken, account.id)}
        onLoggedIn={finishSwitch}
        onCancel={() => setSwitchChoice(null)}
      />

      <UnlockRedirectModal
        open={!!lockedModule}
        title={`Unlock ${lockedModule?.title || "Module"}`}
        itemLabel={lockedModule?.title}
        description={
          lockedModule?.message ||
          "Free preview already used. Please purchase a subscription to continue accessing this module."
        }
        onCancel={() => setLockedModule(null)}
        onConfirm={() => {
          navigate(`/app/subscription?returnTo=${encodeURIComponent(location.pathname)}`);
          setLockedModule(null);
        }}
      />
    </header>
  );
}
