import { useState, useEffect, useCallback } from "react";
import {
  Leaf, Heart, Utensils, Users, Truck,
  ArrowRight, Menu, X, ShieldCheck,
  LayoutDashboard, LogOut, Package, ClipboardList,
  RefreshCw, MapPin, Clock, Sparkles
} from "lucide-react";
import {
  registerUser, loginUser, createDonation,
  getMyDonations, getDonations
} from "./api";
import API from "./api";
import "./App.css";

const toDateTimeLocal = (date, time, period) => {
  if (!date || !time || !period) return "";
  let [hours, minutes] = time.split(":").map(Number);
  if (period === "PM" && hours !== 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;
  return `${date}T${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
};

const formatDateTime = (value) => {
  if (!value) return "Not specified";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: true
  });
};

const getSmartMatchScore = (donation) => {
  const safeTime = new Date(donation.safe_until).getTime();
  if (Number.isNaN(safeTime)) return 50;
  const hoursLeft = (safeTime - Date.now()) / 3600000;
  if (hoursLeft <= 0) return 0;
  if (hoursLeft <= 6) return 100;
  if (hoursLeft <= 12) return 90;
  if (hoursLeft <= 24) return 75;
  return 60;
};

const getList = (data, key) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.[key])) return data[key];
  return [];
};

function App() {
  const [modalMode, setModalMode] = useState(null);
  const [language, setLanguage] = useState("English");
  const [role, setRole] = useState("Food Donor");
  const [menuOpen, setMenuOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const [activeFeature, setActiveFeature] = useState("");
  const [donations, setDonations] = useState([]);
  const [availableDonations, setAvailableDonations] = useState([]);
  const [donorRequests, setDonorRequests] = useState([]);
  const [ngoRequests, setNgoRequests] = useState([]);
  const [myDeliveries, setMyDeliveries] = useState([]);
  const [completedPickups, setCompletedPickups] = useState([]);
  const [pickupActionId, setPickupActionId] = useState(null);
  const [requestedDonationIds, setRequestedDonationIds] = useState([]);

  const [donationLoading, setDonationLoading] = useState(false);
  const [donationMessage, setDonationMessage] = useState("");
  const [requestingId, setRequestingId] = useState(null);
  const [decisionId, setDecisionId] = useState(null);

  const [foodName, setFoodName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [preparationDate, setPreparationDate] = useState("");
  const [preparationClock, setPreparationClock] = useState("12:00");
  const [preparationPeriod, setPreparationPeriod] = useState("PM");
  const [storageDetails, setStorageDetails] = useState("");
  const [safeDate, setSafeDate] = useState("");
  const [safeClock, setSafeClock] = useState("06:00");
  const [safePeriod, setSafePeriod] = useState("PM");
  const [pickupLocation, setPickupLocation] = useState("");
  const [safetyConfirmed, setSafetyConfirmed] = useState(false);

  const translations = {
    English: {
      title: "Share Food.", second: "Spread Hope.",
      subtitle: "Every meal deserves a purpose. Connect surplus food with people who need it.",
      donate: "Donate Food", find: "Find Food",
      how: "How It Works", about: "About Us", impact: "Our Impact"
    },
    Telugu: {
      title: "ఆహారాన్ని పంచండి.", second: "ఆశను నింపండి.",
      subtitle: "మిగిలిన ఆహారాన్ని అవసరమైన వారికి చేరుద్దాం.",
      donate: "ఆహారం దానం చేయండి", find: "ఆహారాన్ని కనుగొనండి",
      how: "ఎలా పనిచేస్తుంది", about: "మా గురించి", impact: "మా ప్రభావం"
    },
    Hindi: {
      title: "भोजन बाँटें।", second: "उम्मीद फैलाएँ।",
      subtitle: "बचे हुए भोजन को जरूरतमंद लोगों तक पहुँचाएँ।",
      donate: "भोजन दान करें", find: "भोजन खोजें",
      how: "यह कैसे काम करता है", about: "हमारे बारे में", impact: "हमारा प्रभाव"
    },
    Tamil: {
      title: "உணவைப் பகிருங்கள்.", second: "நம்பிக்கையைப் பரப்புங்கள்.",
      subtitle: "மீதமுள்ள உணவை தேவைப்படுபவர்களிடம் கொண்டு சேர்ப்போம்.",
      donate: "உணவு வழங்குங்கள்", find: "உணவைக் கண்டறியுங்கள்",
      how: "எப்படி செயல்படுகிறது", about: "எங்களைப் பற்றி", impact: "எங்கள் தாக்கம்"
    },
    Kannada: {
      title: "ಆಹಾರ ಹಂಚಿಕೊಳ್ಳಿ.", second: "ಭರವಸೆ ಹರಡಿ.",
      subtitle: "ಉಳಿದ ಆಹಾರವನ್ನು ಅಗತ್ಯವಿರುವವರಿಗೆ ತಲುಪಿಸೋಣ.",
      donate: "ಆಹಾರ ದಾನ ಮಾಡಿ", find: "ಆಹಾರ ಹುಡುಕಿ",
      how: "ಇದು ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ", about: "ನಮ್ಮ ಬಗ್ಗೆ", impact: "ನಮ್ಮ ಪ್ರಭಾವ"
    },
    Malayalam: {
      title: "ഭക്ഷണം പങ്കിടൂ.", second: "പ്രതീക്ഷ പകരൂ.",
      subtitle: "മിച്ചമുള്ള ഭക്ഷണം ആവശ്യമുള്ളവരിലേക്ക് എത്തിക്കാം.",
      donate: "ഭക്ഷണം നൽകുക", find: "ഭക്ഷണം കണ്ടെത്തുക",
      how: "ഇത് എങ്ങനെ പ്രവർത്തിക്കുന്നു", about: "ഞങ്ങളെക്കുറിച്ച്", impact: "ഞങ്ങളുടെ സ്വാധീനം"
    }
  };

  const t = translations[language] || translations.English;

  const openSignup = (selectedRole = "Food Donor") => {
    setRole(selectedRole);
    setMessage("");
    setPassword("");
    setModalMode("signup");
  };

  const openLogin = () => {
    setMessage("");
    setPassword("");
    setModalMode("login");
  };

  const closeModal = () => {
    setModalMode(null);
    setMessage("");
    setPassword("");
  };

  const handleRegister = async (event) => {
    event.preventDefault();
    if (!fullName.trim() || !email.trim() || !phone.trim() || !password) {
      setMessage("Please fill in all fields.");
      return;
    }
    try {
      setLoading(true);
      setMessage("");
      const result = await registerUser({
        full_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        role,
        preferred_language: language
      });
      setMessage(result.message || "Account created successfully!");
      setFullName("");
      setEmail("");
      setPhone("");
      setPassword("");
    } catch (error) {
      setMessage(error.response?.data?.detail || "Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      setMessage("Please enter your email and password.");
      return;
    }
    try {
      setLoading(true);
      setMessage("");
      const result = await loginUser({ email: email.trim(), password });
      if (result.access_token) {
        sessionStorage.setItem("foodloop_token", result.access_token);
      }
      if (result.user) {
        setCurrentUser(result.user);
        setLanguage(result.user.preferred_language || "English");
        setModalMode(null);
        setPassword("");
        setEmail("");
      } else {
        setMessage("Login response did not contain user details.");
      }
    } catch (error) {
      setMessage(error.response?.data?.detail || "Login failed. Please check your email and password.");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem("foodloop_token");
    setCurrentUser(null);
    setActiveFeature("");
    setDonations([]);
    setAvailableDonations([]);
    setDonorRequests([]);
    setNgoRequests([]);
    setMyDeliveries([]);
    setCompletedPickups([]);
    setRequestedDonationIds([]);
    setMessage("");
    setEmail("");
    setPassword("");
    setModalMode(null);
  };

const loadFeatureData = useCallback(async (feature) => {
  if (!currentUser) return;

  setDonationLoading(true);
  setDonationMessage("");

  try {
    if (feature === "My Donations") {
      const result = await getMyDonations();
      setDonations(getList(result, "donations"));
    }

    if (
      feature === "Browse Available Food" ||
      feature === "Available Pickups"
    ) {
      const result = await getDonations();
      setAvailableDonations(getList(result, "donations"));

      if (
        feature === "Browse Available Food" &&
        currentUser.role === "NGO / Community Kitchen"
      ) {
        const requestsResult = await API.get("/my-donation-requests");
        const requests = getList(requestsResult.data, "requests");

        setNgoRequests(requests);
        setRequestedDonationIds(
          requests.map(r => Number(r.donation_id))
        );
      }
    }

    if (feature === "Donation Requests") {
      const result = await API.get("/donation-requests");
      setDonorRequests(getList(result.data, "requests"));
    }

    if (feature === "My Deliveries" && currentUser.role === "Volunteer") {
      const result = await API.get("/volunteer/my-deliveries");
      setMyDeliveries(getList(result.data, "deliveries"));
    }

    if (feature === "Completed Pickups" && currentUser.role === "Volunteer") {
      const result = await API.get("/volunteer/completed-pickups");
      setCompletedPickups(getList(result.data, "pickups"));
    }

    if (
      feature === "My Requests" &&
      currentUser.role === "NGO / Community Kitchen"
    ) {
      const result = await API.get("/my-donation-requests");
      const requests = getList(result.data, "requests");

      setNgoRequests(requests);
      setRequestedDonationIds(
        requests.map(r => Number(r.donation_id))
      );
    }
  } catch (error) {
    setDonationMessage(
      error.response?.data?.detail || "Unable to load data. Please try again."
    );
  } finally {
    setDonationLoading(false);
  }
}, [currentUser]);

  useEffect(() => {
    if (currentUser && activeFeature) loadFeatureData(activeFeature);
  }, [currentUser, activeFeature, loadFeatureData]);

  const openFeature = (title) => {
    setActiveFeature(title);
    setDonationMessage("");
  };

  const handleDonationSubmit = async (event) => {
    event.preventDefault();
    if (!safetyConfirmed) {
      setDonationMessage("Please confirm the food safety declaration.");
      return;
    }

    const preparationDateTime = toDateTimeLocal(preparationDate, preparationClock, preparationPeriod);
    const safeUntilDateTime = toDateTimeLocal(safeDate, safeClock, safePeriod);

    if (!preparationDateTime || !safeUntilDateTime) {
      setDonationMessage("Please enter both date and time.");
      return;
    }
    if (new Date(safeUntilDateTime) <= new Date()) {
      setDonationMessage("Safe Until must be a future date and time.");
      return;
    }

    try {
      setDonationLoading(true);
      setDonationMessage("");
      const result = await createDonation({
        food_name: foodName.trim(),
        quantity: quantity.trim(),
        preparation_time: preparationDateTime,
        storage_details: storageDetails.trim(),
        safe_until: safeUntilDateTime,
        pickup_location: pickupLocation.trim(),
        safety_confirmed: safetyConfirmed
      });
      setDonationMessage(result.message || "Food donation listed successfully!");
      setFoodName("");
      setQuantity("");
      setPreparationDate("");
      setPreparationClock("12:00");
      setPreparationPeriod("PM");
      setStorageDetails("");
      setSafeDate("");
      setSafeClock("06:00");
      setSafePeriod("PM");
      setPickupLocation("");
      setSafetyConfirmed(false);
      setActiveFeature("My Donations");
    } catch (error) {
      setDonationMessage(error.response?.data?.detail || "Could not submit donation. Please try again.");
    } finally {
      setDonationLoading(false);
    }
  };

  const handleRequestFood = async (donationId) => {
    const id = Number(donationId);
    if (requestedDonationIds.includes(id)) return;

    try {
      setRequestingId(id);
      setDonationMessage("");
      const result = await API.post(`/donations/${id}/request`);

      setRequestedDonationIds(previous =>
        previous.includes(id) ? previous : [...previous, id]
      );
      setDonationMessage(result.data.message || "Food request sent successfully!");

      try {
        const requestsResult = await API.get("/my-donation-requests");
        const requests = getList(requestsResult.data, "requests");
        setNgoRequests(requests);
        setRequestedDonationIds(requests.map(r => Number(r.donation_id)));
      } catch (error) {
        console.error("Request sent, but history refresh failed:", error);
      }
    } catch (error) {
      if (error.response?.status === 409) {
        setRequestedDonationIds(previous =>
          previous.includes(id) ? previous : [...previous, id]
        );
        setDonationMessage("You have already requested this food.");
      } else {
        setDonationMessage(error.response?.data?.detail || "Unable to send request.");
      }
    } finally {
      setRequestingId(null);
    }
  };

  const handleAcceptPickup = async (donationId) => {
    try {
      setPickupActionId(Number(donationId));
      setDonationMessage("");
      const result = await API.post(`/volunteer-pickups/${Number(donationId)}/accept`);
      setDonationMessage(result.data.message || "Pickup accepted successfully.");
      await loadFeatureData("Available Pickups");
    } catch (error) {
      setDonationMessage(error.response?.data?.detail || "Unable to accept this pickup.");
      await loadFeatureData("Available Pickups");
    } finally {
      setPickupActionId(null);
    }
  };

  const handleCompletePickup = async (pickupId) => {
    try {
      setPickupActionId(Number(pickupId));
      setDonationMessage("");
      const result = await API.patch(`/volunteer-pickups/${Number(pickupId)}/complete`);
      setDonationMessage(result.data.message || "Delivery marked as completed.");
      await loadFeatureData("My Deliveries");
    } catch (error) {
      setDonationMessage(error.response?.data?.detail || "Unable to complete this delivery.");
    } finally {
      setPickupActionId(null);
    }
  };

  const handleRequestDecision = async (requestId, status) => {
    const confirmed = window.confirm(`Are you sure you want to ${status.toLowerCase()} this request?`);
    if (!confirmed) return;

    try {
      setDecisionId(requestId);
      setDonationMessage("");
      const result = await API.patch(`/donation-requests/${requestId}`, { status });
      setDonationMessage(result.data.message || `Request ${status.toLowerCase()} successfully.`);
      await loadFeatureData("Donation Requests");
    } catch (error) {
      setDonationMessage(error.response?.data?.detail || "Unable to update this request.");
    } finally {
      setDecisionId(null);
    }
  };

  const dashboardItems = {
    "Food Donor": [
      { icon: <Utensils />, title: "Add Food Donation", description: "Share surplus food with people in need." },
      { icon: <Package />, title: "My Donations", description: "View your listed food donations." },
      { icon: <ClipboardList />, title: "Donation Requests", description: "Review requests received from NGOs." },
      { icon: <Truck />, title: "Pickup Tracking", description: "Follow pickup and delivery progress." }
    ],
    "Restaurant / Hotel": [
      { icon: <Utensils />, title: "Manage Surplus Food", description: "Share surplus food from your restaurant." },
      { icon: <Package />, title: "My Donations", description: "View your restaurant's donations." },
      { icon: <ClipboardList />, title: "Donation Requests", description: "Review incoming requests." },
      { icon: <Truck />, title: "Pickup Tracking", description: "Follow confirmed pickups." }
    ],
    "NGO / Community Kitchen": [
      { icon: <Heart />, title: "Browse Available Food", description: "Explore available food donations." },
      { icon: <ClipboardList />, title: "My Requests", description: "View requests submitted by your organization." },
      { icon: <Package />, title: "Received Donations", description: "View confirmed donations." },
      { icon: <Truck />, title: "Delivery Tracking", description: "Follow food pickup and delivery." }
    ],
        Volunteer: [
          { icon: <Truck />, title: "Available Pickups", description: "Explore pickup opportunities." },
          { icon: <ClipboardList />, title: "My Deliveries", description: "View assigned delivery activities." },
          { icon: <Package />, title: "Completed Pickups", description: "Review completed pickup activities." },
          { icon: <Heart />, title: "Community Impact", description: "See your volunteering contribution." }
        ],
        Admin: [
      {
        icon: <ShieldCheck />,
        title: "Admin Overview",
        description: "View FoodLoop platform statistics."
      },
      {
        icon: <Users />,
        title: "Manage Users",
        description: "View registered users and their roles."
      },
      {
        icon: <Package />,
        title: "All Donations",
        description: "Monitor all food donations."
      },
      {
        icon: <Truck />,
        title: "Volunteer Deliveries",
        description: "Monitor pickup and delivery activities."
      },
      {
        icon: <Heart />,
        title: "Community Impact",
        description: "View FoodLoop community impact."
      }
    ]
  };
    if (currentUser) {
    const items = dashboardItems[currentUser.role] || dashboardItems["Food Donor"];

    return (
      <div className="app dashboard-page">
        <header className="navbar dashboard-navbar">
          <a href="#dashboard" className="logo">
            <span className="logo-icon"><Leaf /></span>
            <span>FoodLoop<span className="logo-ai"> AI</span></span>
          </a>
          <div className="dashboard-nav-right">
            <span className="dashboard-user-name">{currentUser.full_name}</span>
            <button className="login-btn" onClick={handleLogout}>
              <LogOut size={16} /> Sign Out
            </button>
          </div>
        </header>

        <main className="dashboard-content" id="dashboard">
          <div className="dashboard-welcome">
            <span className="section-tag">
              <LayoutDashboard size={15} /> FOODLOOP AI DASHBOARD
            </span>
            <h1>Welcome, {currentUser.full_name}!</h1>
            <p>Welcome to your FoodLoop workspace. Let's make food rescue meaningful today.</p>
            <div className="dashboard-role">
              Your account role: <strong>{currentUser.role}</strong>
            </div>
          </div>

          <div className="dashboard-section-title">
            <h2>Your Activities</h2>
            <p>Choose an activity to get started.</p>
          </div>

          <div className="feature-grid dashboard-grid">
            {items.map((item) => (
              <article
                className="feature-card dashboard-card"
                key={item.title}
                onClick={() => openFeature(item.title)}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === "Enter") openFeature(item.title);
                }}
              >
                <div className="feature-icon green">{item.icon}</div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
                <span className="dashboard-coming-soon">
                  Open <ArrowRight size={14} />
                </span>
              </article>
            ))}
          </div>

          {activeFeature && (
            <section className="dashboard-panel">
              <div className="dashboard-section-title">
                <h2>{activeFeature}</h2>
                <button className="login-btn" onClick={() => setActiveFeature("")}>
                  <X size={16} /> Close
                </button>
              </div>

              {(activeFeature === "Add Food Donation" ||
                activeFeature === "Manage Surplus Food") && (
                <form className="donation-form" onSubmit={handleDonationSubmit}>
                  <p>Enter the food details below to create a donation listing.</p>

                  <label>Food Name</label>
                  <input value={foodName} onChange={e => setFoodName(e.target.value)} placeholder="Example: Vegetable rice" required />

                  <label>Quantity</label>
                  <input value={quantity} onChange={e => setQuantity(e.target.value)} placeholder="Example: 20 meals" required />

                  <label>Preparation Date</label>
                  <input type="date" value={preparationDate} onChange={e => setPreparationDate(e.target.value)} required />

                  <label>Preparation Time</label>
                  <div className="time-input-row">
                    <input type="time" value={preparationClock} onChange={e => setPreparationClock(e.target.value)} required />
                    <select value={preparationPeriod} onChange={e => setPreparationPeriod(e.target.value)}>
                      <option value="AM">AM</option>
                      <option value="PM">PM</option>
                    </select>
                  </div>

                  <label>Storage Details</label>
                  <textarea value={storageDetails} onChange={e => setStorageDetails(e.target.value)} placeholder="Describe how the food has been stored." required />

                  <label>Safe Until Date</label>
                  <input type="date" value={safeDate} onChange={e => setSafeDate(e.target.value)} required />

                  <label>Safe Until Time</label>
                  <div className="time-input-row">
                    <input type="time" value={safeClock} onChange={e => setSafeClock(e.target.value)} required />
                    <select value={safePeriod} onChange={e => setSafePeriod(e.target.value)}>
                      <option value="AM">AM</option>
                      <option value="PM">PM</option>
                    </select>
                  </div>

                  <label>Pickup Location</label>
                  <input value={pickupLocation} onChange={e => setPickupLocation(e.target.value)} placeholder="Enter pickup address or area" required />

                  <label className="safety-check">
                    <input
                      type="checkbox"
                      checked={safetyConfirmed}
                      onChange={e => setSafetyConfirmed(e.target.checked)}
                    />
                    I confirm that the information is accurate and the food has been handled responsibly.
                  </label>

                  {donationMessage && <p className="form-message" role="status">{donationMessage}</p>}

                  <button className="primary-btn" type="submit" disabled={donationLoading}>
                    {donationLoading ? "Submitting..." : "Submit Food Donation"}
                    <ArrowRight size={18} />
                  </button>
                </form>
              )}

              {activeFeature === "My Donations" && (
                <div className="donation-list">
                  {donationLoading ? (
                    <p>Loading your donations...</p>
                  ) : donationMessage ? (
                    <p className="form-message">{donationMessage}</p>
                  ) : donations.length === 0 ? (
                    <p>You haven't added any donations yet.</p>
                  ) : donations.map(donation => (
                    <article className="donation-item" key={donation.id}>
                      <h3><Package size={18} /> {donation.food_name}</h3>
                      <p>Quantity: {donation.quantity}</p>
                      <p><MapPin size={15} /> {donation.pickup_location}</p>
                      <p><Clock size={15} /> Prepared: {formatDateTime(donation.preparation_time)}</p>
                      <p><Clock size={15} /> Safe until: {formatDateTime(donation.safe_until)}</p>
                      <span className="donation-status">{donation.status}</span>
                    </article>
                  ))}
                  <button className="secondary-btn" onClick={() => loadFeatureData("My Donations")}>
                    <RefreshCw size={16} /> Refresh
                  </button>
                </div>
              )}

              {activeFeature === "Browse Available Food" && (
                <div className="donation-list">
                  {donationLoading ? (
                    <p>Loading available food...</p>
                  ) : (
                    <>
                      {donationMessage && <p className="form-message" role="status">{donationMessage}</p>}

                      {availableDonations.length === 0 ? (
                        <p>No available food donations at the moment.</p>
                      ) : availableDonations.map(donation => {
                        const matchScore = getSmartMatchScore(donation);
                        const alreadyRequested = requestedDonationIds.includes(Number(donation.id));

                        return (
                          <article className="donation-item" key={donation.id}>
                            <h3><Utensils size={18} /> {donation.food_name}</h3>
                            <p>Quantity: {donation.quantity}</p>
                            <p>Donor: {donation.donor_name || "FoodLoop Donor"}</p>
                            <p><MapPin size={15} /> {donation.pickup_location}</p>
                            <p><Clock size={15} /> Safe until: {formatDateTime(donation.safe_until)}</p>

                            <div className="smart-match-score">
                              <span><Sparkles size={16} /> Smart Match Priority</span>
                              <strong>{matchScore}%</strong>
                              <p>
                                {matchScore >= 90
                                  ? "High urgency – approaching the donor's safe-until time."
                                  : matchScore >= 60
                                  ? "Available for community food rescue."
                                  : "Please verify the donor's safe-until time before requesting."}
                              </p>
                              <small>Prototype score based on time remaining, not a food-safety certification.</small>
                            </div>

                            <span className="donation-status">
                              {alreadyRequested ? "Requested" : "Available"}
                            </span>

                            {alreadyRequested ? (
                              <button className="primary-btn request-food-btn" disabled type="button">
                                Requested ✓
                              </button>
                            ) : (
                              <button
                                className="primary-btn request-food-btn"
                                type="button"
                                disabled={requestingId === Number(donation.id)}
                                onClick={() => handleRequestFood(donation.id)}
                              >
                                {requestingId === Number(donation.id) ? "Sending..." : "Request Food"}
                                <ArrowRight size={16} />
                              </button>
                            )}
                          </article>
                        );
                      })}

                      <button className="secondary-btn" onClick={() => loadFeatureData("Browse Available Food")}>
                        <RefreshCw size={16} /> Refresh
                      </button>
                    </>
                  )}
                </div>
              )}
{activeFeature === "Available Pickups" && (
  <div className="donation-list">
    {donationMessage && <p className="form-message" role="status">{donationMessage}</p>}
    {donationLoading ? (
      <p>Loading available pickups...</p>
    ) : availableDonations.length === 0 ? (
      <p>No available pickups at the moment.</p>
    ) : (
      availableDonations.map(donation => (
        <article className="donation-item" key={donation.id}>
          <h3><Package size={18} /> {donation.food_name}</h3>
          <p>Quantity: {donation.quantity}</p>
          <p>Donor: {donation.donor_name || "FoodLoop Donor"}</p>
          <p><MapPin size={15} /> Location: {donation.pickup_location}</p>
          <p><Clock size={15} /> Safe until: {formatDateTime(donation.safe_until)}</p>
          <span className="donation-status">{donation.status}</span>
          <button
            className="primary-btn request-food-btn"
            type="button"
            disabled={pickupActionId === Number(donation.id)}
            onClick={() => handleAcceptPickup(donation.id)}
          >
            {pickupActionId === Number(donation.id) ? "Accepting..." : "Accept Pickup"}
            <ArrowRight size={16} />
          </button>
        </article>
      ))
    )}
    <button className="secondary-btn" onClick={() => loadFeatureData("Available Pickups")}>
      <RefreshCw size={16} /> Refresh
    </button>
  </div>
)}

{activeFeature === "My Deliveries" && (
  <div className="donation-list">
    {donationMessage && <p className="form-message" role="status">{donationMessage}</p>}
    {donationLoading ? (
      <p>Loading your deliveries...</p>
    ) : myDeliveries.length === 0 ? (
      <p>You have not accepted any pickups yet.</p>
    ) : myDeliveries.map(delivery => (
      <article className="donation-item" key={delivery.pickup_id}>
        <h3><Truck size={18} /> {delivery.food_name}</h3>
        <p>Quantity: {delivery.quantity}</p>
        <p><MapPin size={15} /> Location: {delivery.pickup_location}</p>
        <p>Safe until: {formatDateTime(delivery.safe_until)}</p>
        <span className="donation-status">{delivery.pickup_status}</span>
        <button
          className="primary-btn request-food-btn"
          type="button"
          disabled={pickupActionId === Number(delivery.pickup_id)}
          onClick={() => handleCompletePickup(delivery.pickup_id)}
        >
          {pickupActionId === Number(delivery.pickup_id) ? "Updating..." : "Mark as Completed"}
          <ArrowRight size={16} />
        </button>
      </article>
    ))}
    <button className="secondary-btn" onClick={() => loadFeatureData("My Deliveries")}>
      <RefreshCw size={16} /> Refresh Deliveries
    </button>
  </div>
)}

{activeFeature === "Completed Pickups" && (
  <div className="donation-list">
    {donationLoading ? (
      <p>Loading completed pickups...</p>
    ) : completedPickups.length === 0 ? (
      <p>No completed pickups yet.</p>
    ) : completedPickups.map(pickup => (
      <article className="donation-item" key={pickup.pickup_id}>
        <h3><Package size={18} /> {pickup.food_name}</h3>
        <p>Quantity: {pickup.quantity}</p>
        <p><MapPin size={15} /> Location: {pickup.pickup_location}</p>
        <p>Completed: {formatDateTime(pickup.completed_at)}</p>
        <span className="donation-status">Completed</span>
      </article>
    ))}
    <button className="secondary-btn" onClick={() => loadFeatureData("Completed Pickups")}>
      <RefreshCw size={16} /> Refresh Completed Pickups
    </button>
  </div>
)}
              {activeFeature === "Donation Requests" && (
                <div className="donation-list">
                  {donationLoading ? (
                    <p>Loading NGO requests...</p>
                  ) : donationMessage ? (
                    <p className="form-message">{donationMessage}</p>
                  ) : donorRequests.length === 0 ? (
                    <p>No NGO requests received yet.</p>
                  ) : donorRequests.map(request => (
                    <article className="donation-item" key={request.request_id}>
                      <h3><ClipboardList size={18} /> {request.food_name}</h3>
                      <p>Quantity: {request.quantity}</p>
                      <p>NGO: {request.ngo_name}</p>
                      <p>Email: {request.ngo_email}</p>
                      <span className="donation-status">{request.request_status}</span>

                      {request.request_status === "Pending" && (
                        <div className="request-actions">
                          <button
                            className="primary-btn"
                            disabled={decisionId === request.request_id}
                            onClick={() => handleRequestDecision(request.request_id, "Accepted")}
                          >
                            {decisionId === request.request_id ? "Updating..." : "Accept"}
                          </button>
                          <button
                            className="secondary-btn"
                            disabled={decisionId === request.request_id}
                            onClick={() => handleRequestDecision(request.request_id, "Rejected")}
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                  <button className="secondary-btn" onClick={() => loadFeatureData("Donation Requests")}>
                    <RefreshCw size={16} /> Refresh Requests
                  </button>
                </div>
              )}

              {activeFeature === "My Requests" && (
                <div className="donation-list">
                  {donationLoading ? (
                    <p>Loading your requests...</p>
                  ) : donationMessage ? (
                    <p className="form-message">{donationMessage}</p>
                  ) : ngoRequests.length === 0 ? (
                    <p>No requests found yet.</p>
                  ) : ngoRequests.map(request => (
                    <article className="donation-item" key={request.request_id}>
                      <h3><Utensils size={18} /> {request.food_name}</h3>
                      <p>Quantity: {request.quantity}</p>
                      <p>Donor: {request.donor_name}</p>
                      <span className="donation-status">{request.request_status}</span>
                    </article>
                  ))}
                  <button className="secondary-btn" onClick={() => loadFeatureData("My Requests")}>
                    <RefreshCw size={16} /> Refresh
                  </button>
                </div>
              )}

              {![
                "Add Food Donation", "Manage Surplus Food",
                "My Donations", "Browse Available Food",
                "Donation Requests", "My Requests", "Available Pickups",
                "My Deliveries", "Completed Pickups"
              ].includes(activeFeature) && (
                <div className="feature-placeholder">
                  <ClipboardList size={32} />
                  <h3>{activeFeature}</h3>
                  <p>This workflow is not connected to the backend yet.</p>
                </div>
              )}
            </section>
          )}

          <section className="dashboard-impact">
            <div>
              <Heart size={28} />
              <h2>Rescue Food. Reduce Waste. Rebuild Hope.</h2>
              <p>Your actions can help connect surplus food with communities that need it.</p>
            </div>
          </section>
        </main>
        <footer className="dashboard-footer">FoodLoop AI © 2026</footer>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="navbar">
        <a href="#home" className="logo">
          <span className="logo-icon"><Leaf /></span>
          <span>FoodLoop<span className="logo-ai"> AI</span></span>
        </a>

        <button className="mobile-menu" onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? <X /> : <Menu />}
        </button>

        <nav className={menuOpen ? "nav-links open" : "nav-links"}>
          <a href="#home" onClick={() => setMenuOpen(false)}>Home</a>
          <a href="#how" onClick={() => setMenuOpen(false)}>{t.how}</a>
          <a href="#about" onClick={() => setMenuOpen(false)}>{t.about}</a>
          <a href="#impact" onClick={() => setMenuOpen(false)}>{t.impact}</a>
        </nav>

        <div className="nav-actions">
          <select value={language} onChange={e => setLanguage(e.target.value)}>
            {Object.keys(translations).map(lang => <option key={lang}>{lang}</option>)}
          </select>
          <button className="login-btn" onClick={openLogin}>Sign In</button>
          <button className="nav-join" onClick={() => openSignup("Food Donor")}>
            Join Us <ArrowRight size={16} />
          </button>
        </div>
      </header>

      <main>
        <section className="hero" id="home">
          <div className="hero-content">
            <div className="eyebrow">
              <span className="live-dot"></span>
              AI POWERED FOOD RESCUE PLATFORM
            </div>
            <h1>{t.title}<br /><span>{t.second}</span></h1>
            <p className="hero-description">{t.subtitle}</p>
            <div className="hero-buttons">
              <button className="primary-btn" onClick={() => openSignup("Food Donor")}>
                {t.donate} <ArrowRight size={18} />
              </button>
              <button className="secondary-btn" onClick={() => openSignup("NGO / Community Kitchen")}>
                {t.find}
              </button>
            </div>
            <div className="hero-trust">
              <ShieldCheck size={19} />
              <span>Responsible food sharing • Community powered</span>
            </div>
          </div>

          <div className="hero-visual">
            <img
              src="https://images.unsplash.com/photo-1547592180-85f173990554?w=1000"
              alt="Fresh nutritious food"
            />
            <div className="floating-card card-top">
              <span className="floating-icon"><Heart size={19} /></span>
              <div><strong>Food with purpose</strong><small>Share goodness today</small></div>
            </div>
            <div className="floating-card card-bottom">
              <span className="floating-icon green"><Leaf size={20} /></span>
              <div><strong>Less waste, more hope</strong><small>Every contribution matters</small></div>
            </div>
          </div>
        </section>

        <section className="features" id="about">
          <div className="section-heading">
            <span className="section-tag">WHY FOODLOOP AI?</span>
            <h2>Turning surplus into <span>something meaningful.</span></h2>
            <p>A smarter way to connect food donors, NGOs and volunteers.</p>
          </div>
          <div className="feature-grid">
            <article className="feature-card">
              <div className="feature-icon orange"><Utensils /></div>
              <h3>Share Surplus Food</h3>
              <p>Donors can list available surplus food and pickup details.</p>
            </article>
            <article className="feature-card">
              <div className="feature-icon green"><Leaf /></div>
              <h3>AI Smart Matching</h3>
              <p>Prioritize listings using urgency information and help NGOs review available donations.</p>
            </article>
            <article className="feature-card">
              <div className="feature-icon purple"><Users /></div>
              <h3>Connect Communities</h3>
              <p>Bring donors and verified community organizations together.</p>
            </article>
            <article className="feature-card">
              <div className="feature-icon blue"><Truck /></div>
              <h3>Track Food Rescue</h3>
              <p>Follow donation requests and pickup progress in one place.</p>
            </article>
          </div>
        </section>

        <section className="how-section" id="how">
          <div className="section-heading">
            <span className="section-tag">SIMPLE PROCESS</span>
            <h2>Good food. <span>Good people.</span> One connection.</h2>
            <p>Four simple steps to make a difference.</p>
          </div>
          <div className="steps-grid">
            {[
              ["01", "Donate", "A donor lists surplus food."],
              ["02", "Prioritize", "The prototype highlights time-sensitive listings."],
              ["03", "Confirm", "The donor reviews and confirms requests."],
              ["04", "Deliver", "Volunteers can help coordinate pickup."]
            ].map(([number, title, description]) => (
              <div className="step-card" key={number}>
                <span>{number}</span><h3>{title}</h3><p>{description}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="impact-section" id="impact">
          <div>
            <span className="section-tag">OUR MISSION</span>
            <h2>A little sharing can make <span>a big difference.</span></h2>
            <p>FoodLoop AI aims to reduce avoidable food waste and help communities access surplus food responsibly.</p>
          </div>
          <div className="impact-note">
            <Heart size={30} />
            <h3>Rescue Food. Reduce Waste. Rebuild Hope.</h3>
            <p>Impact numbers will appear here as verified donations are completed.</p>
          </div>
        </section>

        <section className="join-section">
          <h2>Be part of the food rescue movement.</h2>
          <p>One connection can make a meaningful difference.</p>
          <button className="primary-btn" onClick={() => openSignup("Food Donor")}>
            Get Started <ArrowRight size={18} />
          </button>
        </section>
      </main>

      <footer>
        <a href="#home" className="logo">
          <span className="logo-icon"><Leaf /></span>
          FoodLoop<span className="logo-ai"> AI</span>
        </a>
        <p>Rescue Food. Reduce Waste. Rebuild Hope.</p>
        <span>© 2026 FoodLoop AI</span>
      </footer>

      {modalMode && (
        <div className="modal-backdrop" onClick={closeModal}>
          <div className="signup-modal" onClick={e => e.stopPropagation()}>
            <button className="close-modal" onClick={closeModal} type="button">
              <X />
            </button>

            {modalMode === "signup" ? (
              <>
                <span className="section-tag">JOIN FOODLOOP AI</span>
                <h2>Create your account</h2>
                <p>Enter your details to join our food rescue community.</p>
                <form onSubmit={handleRegister}>
                  <label>Full Name</label>
                  <input type="text" placeholder="Enter your full name" value={fullName} onChange={e => setFullName(e.target.value)} required />
                  <label>Email Address</label>
                  <input type="email" placeholder="Enter your email" value={email} onChange={e => setEmail(e.target.value)} required />
                  <label>Phone Number</label>
                  <input type="tel" placeholder="Enter your phone number" value={phone} onChange={e => setPhone(e.target.value)} required />
                  <label>Password</label>
                  <input type="password" placeholder="Minimum 8 characters" value={password} onChange={e => setPassword(e.target.value)} minLength={8} required />
                  <label>Preferred Language</label>
                  <select value={language} onChange={e => setLanguage(e.target.value)}>
                    {Object.keys(translations).map(lang => <option key={lang}>{lang}</option>)}
                  </select>
                  <label>Your Role</label>
                  <select value={role} onChange={e => setRole(e.target.value)}>
                    <option>Food Donor</option>
                    <option>Restaurant / Hotel</option>
                    <option>NGO / Community Kitchen</option>
                    <option>Volunteer</option>
                  </select>
                  {message && <p className="form-message" role="status">{message}</p>}
                  <button className="primary-btn modal-continue" type="submit" disabled={loading}>
                    {loading ? "Creating Account..." : "Create Account"} <ArrowRight size={18} />
                  </button>
                </form>
                <p className="auth-switch">
                  Already have an account?{" "}
                  <button type="button" onClick={openLogin}>Sign In</button>
                </p>
              </>
            ) : (
              <>
                <span className="section-tag">WELCOME BACK</span>
                <h2>Sign In to FoodLoop</h2>
                <p>Enter your registered email and password.</p>
                <form onSubmit={handleLogin}>
                  <label>Email Address</label>
                  <input type="email" placeholder="Enter your registered email" value={email} onChange={e => setEmail(e.target.value)} required />
                  <label>Password</label>
                  <input type="password" placeholder="Enter your password" value={password} onChange={e => setPassword(e.target.value)} required />
                  {message && <p className="form-message" role="status">{message}</p>}
                  <button className="primary-btn modal-continue" type="submit" disabled={loading}>
                    {loading ? "Signing In..." : "Sign In"} <ArrowRight size={18} />
                  </button>
                </form>
                <p className="auth-switch">
                  Don't have an account?{" "}
                  <button type="button" onClick={() => openSignup("Food Donor")}>Create Account</button>
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;