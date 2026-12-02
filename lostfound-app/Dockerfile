# 다시찾기 웹 화면을 Docker 이미지로 만들기
# 1단계: Node 로 Expo 웹 화면을 만든다 (결과: dist 폴더)
FROM node:22-alpine AS build
WORKDIR /app

# 패키지 먼저 설치 (코드만 바뀌면 이 단계는 캐시를 다시 씀)
COPY package*.json ./
RUN npm ci || npm install

# 앱 코드 복사 후 웹용으로 내보내기
COPY . .
ARG EXPO_PUBLIC_API_URL
ENV EXPO_PUBLIC_API_URL=${EXPO_PUBLIC_API_URL}
ENV CI=1
RUN npx expo export -p web

# 2단계: 만든 화면만 nginx 로 서비스 (이미지 크기가 작아짐)
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
