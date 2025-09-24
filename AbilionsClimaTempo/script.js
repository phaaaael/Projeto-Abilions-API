class WeatherDashboard {
    constructor() {
        this.baseUrl = 'https://api.open-meteo.com/v1/forecast';
        this.currentWeatherEl = document.getElementById('currentWeather');
        this.forecastContainerEl = document.getElementById('forecastContainer');
        this.forecastSectionEl = document.getElementById('forecastSection');
        this.cityInputEl = document.getElementById('cityInput');
        this.searchBtnEl = document.getElementById('searchBtn');
        this.themeToggleEl = document.getElementById('themeToggle');
        this.weatherLoadingEl = document.getElementById('weatherLoading');
        
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.loadTheme();
        this.loadDefaultCity();
    }

    setupEventListeners() {
        this.searchBtnEl.addEventListener('click', () => this.handleSearch());
        this.cityInputEl.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.handleSearch();
            }
        });
        this.themeToggleEl.addEventListener('click', () => this.toggleTheme());
    }

    async handleSearch() {
        const city = this.cityInputEl.value.trim();
        if (!city) {
            this.showError('Por favor, digite o nome de uma cidade.');
            return;
        }

        this.showLoading();
        try {
            // First, get coordinates for the city using a geocoding service (e.g., OpenStreetMap Nominatim)
            const geoUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(city)}&format=json&limit=1`;
            const geoResponse = await fetch(geoUrl);
            const geoData = await geoResponse.json();

            if (!geoData || geoData.length === 0) {
                throw new Error('Coordenadas da cidade não encontradas.');
            }

            const { lat, lon, display_name } = geoData[0];
            await this.getWeatherData(lat, lon, display_name);
        } catch (error) {
            this.showError('Cidade não encontrada ou erro ao buscar dados. Tente novamente.');
            console.error('Error fetching weather data:', error);
        }
    }

    async getWeatherData(latitude, longitude, cityName) {
        const weatherUrl = `${this.baseUrl}?latitude=${latitude}&longitude=${longitude}&current_weather=true&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=6`;

        const response = await fetch(weatherUrl);
        if (!response.ok) {
            throw new Error('Erro ao buscar dados do clima.');
        }

        const data = await response.json();
        this.displayCurrentWeather(data, cityName);
        this.displayForecast(data);
        this.hideLoading();
    }

    displayCurrentWeather(data, cityName) {
        const current = data.current_weather;
        const hourly = data.hourly;
        const weatherCode = current.weathercode;
        const temperature = Math.round(current.temperature);
        const windSpeed = Math.round(current.windspeed * 3.6); // Convert m/s to km/h

        // Find current humidity and weather description from hourly data
        const currentTimeIndex = hourly.time.findIndex(time => new Date(time).getHours() === new Date(current.time).getHours());
        const humidity = hourly.relative_humidity_2m[currentTimeIndex];
        const weatherDescription = this.getWeatherDescription(weatherCode);
        const weatherIcon = this.getWeatherIcon(weatherCode, current.is_day);

        this.currentWeatherEl.innerHTML = `
            <div class="weather-info">
                <div class="weather-main">
                    <h2 class="city-name">
                        <i class="fas fa-map-marker-alt"></i>
                        ${cityName.split(',')[0].trim()}
                    </h2>
                    <p class="weather-description">${weatherDescription}</p>
                    <div class="temperature">${temperature}°C</div>
                    <p class="feels-like">Vento: ${windSpeed} km/h</p>
                </div>
                <div class="weather-icon-container">
                    <i class="weather-icon ${weatherIcon}"></i>
                </div>
            </div>
            <div class="weather-details">
                <div class="detail-item">
                    <i class="fas fa-tint"></i>
                    <span class="detail-value">${humidity}%</span>
                    <span class="detail-label">Umidade</span>
                </div>
                <div class="detail-item">
                    <i class="fas fa-wind"></i>
                    <span class="detail-value">${windSpeed} km/h</span>
                    <span class="detail-label">Vento</span>
                </div>
                <!-- Open-Meteo does not provide 'feels_like' or 'pressure' directly in current_weather, 
                     so we'll use wind for another detail for now. -->
                <div class="detail-item">
                    <i class="fas fa-cloud"></i>
                    <span class="detail-value">${this.getWeatherDescription(weatherCode)}</span>
                    <span class="detail-label">Condição</span>
                </div>
                <div class="detail-item">
                    <i class="fas fa-sun"></i>
                    <span class="detail-value">${current.is_day ? 'Dia' : 'Noite'}</span>
                    <span class="detail-label">Período</span>
                </div>
            </div>
        `;
    }

    displayForecast(data) {
        const daily = data.daily;
        this.forecastContainerEl.innerHTML = '';

        // Display forecast for the next 5 days (skipping today)
        for (let i = 1; i < Math.min(daily.time.length, 6); i++) {
            const date = new Date(daily.time[i]);
            const day = this.formatDate(date);
            const maxTemp = Math.round(daily.temperature_2m_max[i]);
            const minTemp = Math.round(daily.temperature_2m_min[i]);
            const weatherCode = daily.weather_code[i];
            const weatherDescription = this.getWeatherDescription(weatherCode);
            const weatherIcon = this.getWeatherIcon(weatherCode, true); // Assume day for forecast icons

            this.forecastContainerEl.innerHTML += `
                <div class="forecast-card">
                    <div class="forecast-day">${day}</div>
                    <i class="forecast-icon ${weatherIcon}"></i>
                    <div class="forecast-description">${weatherDescription}</div>
                    <div class="forecast-temps">
                        <span class="temp-max">${maxTemp}°</span>
                        <span class="temp-min">${minTemp}°</span>
                    </div>
                </div>
            `;
        }

        this.forecastSectionEl.classList.remove('hidden');
    }

    getWeatherIcon(code, isDay) {
        // WMO Weather interpretation codes (WWMO)
        // https://www.nodc.noaa.gov/archive/arc0021/0002199/1.1/data/0-data/HTML/WMO-CODE/WMO4677.HTM
        // Simplified mapping for common icons
        if (code === 0) return isDay ? 'fas fa-sun' : 'fas fa-moon'; // Clear sky
        if (code > 0 && code < 4) return 'fas fa-cloud'; // Mainly clear, partly cloudy, overcast
        if (code >= 51 && code <= 67) return 'fas fa-cloud-rain'; // Drizzle, Rain
        if (code >= 71 && code <= 77) return 'fas fa-snowflake'; // Snow
        if (code >= 80 && code <= 82) return 'fas fa-cloud-showers-heavy'; // Rain showers
        if (code >= 85 && code <= 86) return 'fas fa-snowflake'; // Snow showers
        if (code >= 95 && code <= 99) return 'fas fa-bolt'; // Thunderstorm
        return 'fas fa-cloud'; // Default
    }

    getWeatherDescription(code) {
        // WMO Weather interpretation codes (WWMO)
        const descriptions = {
            0: 'Céu limpo',
            1: 'Principalmente limpo',
            2: 'Parcialmente nublado',
            3: 'Nublado',
            45: 'Nevoeiro',
            48: 'Nevoeiro depositante de rime',
            51: 'Chuvisco leve',
            53: 'Chuvisco moderado',
            55: 'Chuvisco denso',
            56: 'Chuvisco congelante leve',
            57: 'Chuvisco congelante denso',
            61: 'Chuva leve',
            63: 'Chuva moderada',
            65: 'Chuva forte',
            66: 'Chuva congelante leve',
            67: 'Chuva congelante forte',
            71: 'Queda de neve leve',
            73: 'Queda de neve moderada',
            75: 'Queda de neve forte',
            77: 'Grãos de neve',
            80: 'Pancadas de chuva leves',
            81: 'Pancadas de chuva moderadas',
            82: 'Pancadas de chuva violentas',
            85: 'Pancadas de neve leves',
            86: 'Pancadas de neve fortes',
            95: 'Trovoada leve ou moderada',
            96: 'Trovoada com granizo leve',
            99: 'Trovoada com granizo forte'
        };
        return descriptions[code] || 'Condição desconhecida';
    }

    formatDate(date) {
        const today = new Date();
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        if (date.toDateString() === today.toDateString()) {
            return 'Hoje';
        } else if (date.toDateString() === tomorrow.toDateString()) {
            return 'Amanhã';
        } else {
            return date.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' });
        }
    }

    showLoading() {
        this.weatherLoadingEl.style.display = 'flex';
        this.forecastSectionEl.classList.add('hidden');
        const existingWeatherInfo = this.currentWeatherEl.querySelector('.weather-info');
        if (existingWeatherInfo) {
            existingWeatherInfo.style.display = 'none';
        }
    }

    hideLoading() {
        this.weatherLoadingEl.style.display = 'none';
        const existingWeatherInfo = this.currentWeatherEl.querySelector('.weather-info');
        if (existingWeatherInfo) {
            existingWeatherInfo.style.display = 'grid';
        }
    }

    showError(message) {
        this.hideLoading();
        this.currentWeatherEl.innerHTML = `
            <div class="error-message">
                <i class="fas fa-exclamation-triangle"></i>
                <p>${message}</p>
            </div>
        `;
        this.forecastSectionEl.classList.add('hidden');
    }

    toggleTheme() {
        const currentTheme = document.documentElement.getAttribute('data-theme');
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        
        document.documentElement.setAttribute('data-theme', newTheme);
        localStorage.setItem('theme', newTheme);
        
        const icon = this.themeToggleEl.querySelector('i');
        icon.className = newTheme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
    }

    loadTheme() {
        const savedTheme = localStorage.getItem('theme') || 'light';
        document.documentElement.setAttribute('data-theme', savedTheme);
        
        const icon = this.themeToggleEl.querySelector('i');
        icon.className = savedTheme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
    }

    async loadDefaultCity() {
        // Try to get user's location
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                async (position) => {
                    try {
                        const { latitude, longitude } = position.coords;
                        // Reverse geocoding to get city name for display
                        const geoUrl = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=10`;
                        const geoResponse = await fetch(geoUrl);
                        const geoData = await geoResponse.json();
                        const cityName = geoData.address.city || geoData.address.town || geoData.address.village || 'Sua Localização';
                        
                        this.cityInputEl.value = cityName;
                        await this.getWeatherData(latitude, longitude, cityName);
                    } catch (error) {
                        console.error('Error getting location weather:', error);
                        this.loadFallbackCity();
                    }
                },
                () => {
                    this.loadFallbackCity();
                }
            );
        } else {
            this.loadFallbackCity();
        }
    }

    async loadFallbackCity() {
        // Fallback to São Paulo
        try {
            this.cityInputEl.value = 'São Paulo';
            const geoUrl = `https://nominatim.openstreetmap.org/search?q=São Paulo&format=json&limit=1`;
            const geoResponse = await fetch(geoUrl);
            const geoData = await geoResponse.json();
            const { lat, lon, display_name } = geoData[0];
            await this.getWeatherData(lat, lon, display_name);
        } catch (error) {
            this.showError('Erro ao carregar dados do clima. Tente buscar por uma cidade.');
        }
    }
}

// Initialize the weather dashboard when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new WeatherDashboard();
});

