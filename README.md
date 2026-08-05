# Smart Student Task & Deadline Tracker

A web-based academic productivity platform designed to help students manage assignments, deadlines, and collaborative tasks efficiently.

## Problem Statement

Students often struggle to manage multiple assignments, project deadlines, and group tasks using scattered tools like notebooks, messaging apps, and basic to-do lists. This leads to missed deadlines, poor organization, and reduced productivity.

## Solution

This project provides a centralized platform where students can:

- Create and manage tasks
- Set deadlines
- Assign task priorities
- Track task progress
- Mark tasks as completed
- Collaborate through group tasks
- Get AI-generated task suggestions

## Features

### Authentication
- User Signup
- User Login
- Logout functionality

### Task Management
- Add tasks
- Edit tasks
- Delete tasks
- Set deadlines
- Set priority levels

### Task Tracking
- Pending task tracking
- Completed task tracking
- Task history management

### Group Collaboration
- Create groups
- Join groups
- Assign group tasks

### AI Integration
- Gemini API for smart task suggestions

## Tech Stack

### Frontend
- React
- TypeScript
- Tailwind CSS
- Vite

### Backend & Database
- Firebase Authentication
- Firebase Firestore

### API
- Google Gemini API

## Installation

### Prerequisites
- Node.js
- npm

### Steps

1. Clone the repository

```bash
git clone <repository-url>
```

2. Install dependencies

```bash
npm install
```

3. Create `.env.local`

```env
VITE_GEMINI_API_KEY=your_api_key
VITE_FIREBASE_API_KEY=your_api_key
```

4. Start the development server

```bash
npm run dev
```

## Future Enhancements

- Google Calendar integration
- Email reminders
- Mobile application
- AI-based schedule optimization

## Team Members

- Om Gadhave
- Amey Garkar
- Nikhil Girase

## Conclusion

This system improves student productivity by providing centralized academic task management with collaboration and AI assistance.