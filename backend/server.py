from fastapi import FastAPI, APIRouter, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt
from passlib.context import CryptContext
import socketio
import asyncio
import random

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT Configuration
JWT_SECRET = os.environ.get('JWT_SECRET', 'teacher-monitoring-secret-key-change-in-production')
JWT_ALGORITHM = 'HS256'
JWT_EXPIRATION_HOURS = 24

# Password hashing
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()

# Socket.IO setup
sio = socketio.AsyncServer(
    async_mode='asgi',
    cors_allowed_origins='*',
    logger=False,
    engineio_logger=False
)

# Create the main app
app = FastAPI()
api_router = APIRouter(prefix="/api")

# Models
class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    email: EmailStr
    password_hash: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class UserRegister(BaseModel):
    name: str
    email: EmailStr
    password: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class Session(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    teacher_id: str
    title: str
    started_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    ended_at: Optional[datetime] = None
    is_simulation: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class SessionCreate(BaseModel):
    title: str
    is_simulation: bool = False

class Student(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    session_id: str
    name: str
    avatar_url: str = ""
    last_emotion: str = "Neutral"
    last_focus: int = 50
    last_hr: int = 75
    last_updated: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class StudentCreate(BaseModel):
    session_id: str
    name: str
    avatar_url: str = ""

class EmotionEvent(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    session_id: str
    student_id: str
    emotion: str
    focus: int
    hr: int
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class EmotionEventCreate(BaseModel):
    student_id: str
    emotion: str
    focus: int
    hr: int

# Helper functions
def hash_password(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def create_token(user_id: str) -> str:
    payload = {
        'user_id': user_id,
        'exp': datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRATION_HOURS)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        token = credentials.credentials
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload.get('user_id')
        if not user_id:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
        user = await db.users.find_one({"id": user_id}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")

# Auth routes
@api_router.post("/auth/register")
async def register(user_data: UserRegister):
    existing_user = await db.users.find_one({"email": user_data.email}, {"_id": 0})
    if existing_user:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already registered")
    
    user = User(
        name=user_data.name,
        email=user_data.email,
        password_hash=hash_password(user_data.password)
    )
    
    doc = user.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    await db.users.insert_one(doc)
    
    token = create_token(user.id)
    return {"token": token, "user": {"id": user.id, "name": user.name, "email": user.email}}

@api_router.post("/auth/login")
async def login(login_data: UserLogin):
    user = await db.users.find_one({"email": login_data.email}, {"_id": 0})
    if not user or not verify_password(login_data.password, user['password_hash']):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    
    token = create_token(user['id'])
    return {"token": token, "user": {"id": user['id'], "name": user['name'], "email": user['email']}}

# Session routes
@api_router.get("/sessions")
async def get_sessions(current_user: dict = Depends(get_current_user)):
    sessions = await db.sessions.find({"teacher_id": current_user['id']}, {"_id": 0}).to_list(1000)
    for session in sessions:
        if isinstance(session.get('started_at'), str):
            session['started_at'] = datetime.fromisoformat(session['started_at'])
        if session.get('ended_at') and isinstance(session['ended_at'], str):
            session['ended_at'] = datetime.fromisoformat(session['ended_at'])
    return sessions

@api_router.post("/sessions")
async def create_session(session_data: SessionCreate, current_user: dict = Depends(get_current_user)):
    session = Session(
        teacher_id=current_user['id'],
        title=session_data.title,
        is_simulation=session_data.is_simulation
    )
    
    doc = session.model_dump()
    doc['started_at'] = doc['started_at'].isoformat()
    doc['created_at'] = doc['created_at'].isoformat()
    await db.sessions.insert_one(doc)
    
    return session

@api_router.get("/sessions/{session_id}")
async def get_session(session_id: str, current_user: dict = Depends(get_current_user)):
    session = await db.sessions.find_one({"id": session_id, "teacher_id": current_user['id']}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    return session

@api_router.delete("/sessions/{session_id}")
async def end_session(session_id: str, current_user: dict = Depends(get_current_user)):
    result = await db.sessions.update_one(
        {"id": session_id, "teacher_id": current_user['id']},
        {"$set": {"ended_at": datetime.now(timezone.utc).isoformat()}}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    return {"message": "Session ended"}

# Student routes
@api_router.get("/sessions/{session_id}/students")
async def get_students(session_id: str, current_user: dict = Depends(get_current_user)):
    session = await db.sessions.find_one({"id": session_id, "teacher_id": current_user['id']}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    
    students = await db.students.find({"session_id": session_id}, {"_id": 0}).to_list(1000)
    for student in students:
        if isinstance(student.get('last_updated'), str):
            student['last_updated'] = datetime.fromisoformat(student['last_updated'])
    return students

@api_router.post("/sessions/{session_id}/students")
async def create_student(session_id: str, student_data: StudentCreate, current_user: dict = Depends(get_current_user)):
    session = await db.sessions.find_one({"id": session_id, "teacher_id": current_user['id']}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    
    student = Student(
        session_id=session_id,
        name=student_data.name,
        avatar_url=student_data.avatar_url
    )
    
    doc = student.model_dump()
    doc['last_updated'] = doc['last_updated'].isoformat()
    await db.students.insert_one(doc)
    
    return student

# Emotion event routes
@api_router.post("/sessions/{session_id}/events")
async def create_emotion_event(session_id: str, event_data: EmotionEventCreate, current_user: dict = Depends(get_current_user)):
    session = await db.sessions.find_one({"id": session_id, "teacher_id": current_user['id']}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    
    event = EmotionEvent(
        session_id=session_id,
        student_id=event_data.student_id,
        emotion=event_data.emotion,
        focus=event_data.focus,
        hr=event_data.hr
    )
    
    doc = event.model_dump()
    doc['timestamp'] = doc['timestamp'].isoformat()
    await db.events.insert_one(doc)
    
    # Update student
    await db.students.update_one(
        {"id": event_data.student_id},
        {"$set": {
            "last_emotion": event_data.emotion,
            "last_focus": event_data.focus,
            "last_hr": event_data.hr,
            "last_updated": datetime.now(timezone.utc).isoformat()
        }}
    )
    
    # Emit socket update
    student = await db.students.find_one({"id": event_data.student_id}, {"_id": 0})
    if student:
        await sio.emit('update_student', student, room=session_id)
    
    # Compute and emit recommendation
    recommendation = await compute_recommendation(session_id)
    await sio.emit('recommendation', recommendation, room=session_id)
    
    return event

@api_router.get("/sessions/{session_id}/events")
async def get_events(session_id: str, since: Optional[str] = None, current_user: dict = Depends(get_current_user)):
    session = await db.sessions.find_one({"id": session_id, "teacher_id": current_user['id']}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    
    query = {"session_id": session_id}
    if since:
        query['timestamp'] = {"$gt": since}
    
    events = await db.events.find(query, {"_id": 0}).to_list(10000)
    return events

@api_router.get("/sessions/{session_id}/summary")
async def get_session_summary(session_id: str, current_user: dict = Depends(get_current_user)):
    session = await db.sessions.find_one({"id": session_id, "teacher_id": current_user['id']}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    
    students = await db.students.find({"session_id": session_id}, {"_id": 0}).to_list(1000)
    
    total_students = len(students)
    if total_students == 0:
        return {
            "overall_engagement": 0,
            "students_needing_attention": 0,
            "sentiment_distribution": {},
            "avg_focus": 0,
            "avg_hr": 0
        }
    
    confused_frustrated = [s for s in students if s['last_emotion'] in ['Confused', 'Frustrated']]
    low_focus = [s for s in students if s['last_focus'] < 40]
    needing_attention = len(set([s['id'] for s in confused_frustrated] + [s['id'] for s in low_focus]))
    
    sentiment_dist = {}
    for student in students:
        emotion = student['last_emotion']
        sentiment_dist[emotion] = sentiment_dist.get(emotion, 0) + 1
    
    avg_focus = sum(s['last_focus'] for s in students) / total_students
    avg_hr = sum(s['last_hr'] for s in students) / total_students
    overall_engagement = max(0, min(100, avg_focus - (needing_attention / total_students * 100)))
    
    return {
        "overall_engagement": round(overall_engagement, 1),
        "students_needing_attention": needing_attention,
        "sentiment_distribution": sentiment_dist,
        "avg_focus": round(avg_focus, 1),
        "avg_hr": round(avg_hr, 1),
        "total_students": total_students
    }

async def compute_recommendation(session_id: str):
    students = await db.students.find({"session_id": session_id}, {"_id": 0}).to_list(1000)
    total = len(students) or 1
    count_cf = len([s for s in students if s['last_emotion'] in ['Confused', 'Frustrated']])
    ratio = count_cf / total
    
    if ratio > 0.5:
        return {
            "level": "CRITICAL",
            "message": "CRITICAL: More than 50% of class shows confusion/frustration.",
            "suggestion": "Pause lecture and run a quick 2-question poll or mini-quiz."
        }
    elif ratio >= 0.2:
        return {
            "level": "ALERT",
            "message": "ALERT: 20-50% of class showing confusion.",
            "suggestion": "Try a guided code review or re-explain last topic."
        }
    else:
        return {
            "level": "OK",
            "message": "OK: Class engagement within acceptable range.",
            "suggestion": "Continue with current approach."
        }

# Socket.IO events
@sio.event
async def connect(sid, environ):
    logger.info(f"Client connected: {sid}")

@sio.event
async def disconnect(sid):
    logger.info(f"Client disconnected: {sid}")

@sio.event
async def join(sid, data):
    session_id = data.get('sessionId')
    if session_id:
        sio.enter_room(sid, session_id)
        logger.info(f"Client {sid} joined session {session_id}")

@sio.event
async def student_event(sid, data):
    session_id = data.get('sessionId')
    student_id = data.get('studentId')
    emotion = data.get('emotion')
    focus = data.get('focus')
    hr = data.get('hr')
    
    if not all([session_id, student_id, emotion, focus is not None, hr is not None]):
        return
    
    # Update student
    await db.students.update_one(
        {"id": student_id},
        {"$set": {
            "last_emotion": emotion,
            "last_focus": focus,
            "last_hr": hr,
            "last_updated": datetime.now(timezone.utc).isoformat()
        }}
    )
    
    # Save event
    event = EmotionEvent(
        session_id=session_id,
        student_id=student_id,
        emotion=emotion,
        focus=focus,
        hr=hr
    )
    doc = event.model_dump()
    doc['timestamp'] = doc['timestamp'].isoformat()
    await db.events.insert_one(doc)
    
    # Emit update
    student = await db.students.find_one({"id": student_id}, {"_id": 0})
    if student:
        await sio.emit('update_student', student, room=session_id)
    
    # Compute and emit recommendation
    recommendation = await compute_recommendation(session_id)
    await sio.emit('recommendation', recommendation, room=session_id)

# Simulation task
simulation_tasks = {}

async def run_simulation(session_id: str):
    """Simulation loop for demo purposes"""
    students = await db.students.find({"session_id": session_id}, {"_id": 0}).to_list(1000)
    
    while session_id in simulation_tasks:
        for student in students:
            # Random walk for realistic changes
            current_focus = student.get('last_focus', 50)
            current_hr = student.get('last_hr', 75)
            
            # Adjust focus (±5-15)
            new_focus = max(0, min(100, current_focus + random.randint(-15, 15)))
            
            # Adjust HR (±2-8 bpm)
            new_hr = max(60, min(120, current_hr + random.randint(-8, 8)))
            
            # Randomly select emotion with realistic distribution
            emotions = ['Engaged', 'Engaged', 'Neutral', 'Neutral', 'Confused', 'Frustrated', 'Bored']
            new_emotion = random.choice(emotions)
            
            # Update database
            await db.students.update_one(
                {"id": student['id']},
                {"$set": {
                    "last_emotion": new_emotion,
                    "last_focus": new_focus,
                    "last_hr": new_hr,
                    "last_updated": datetime.now(timezone.utc).isoformat()
                }}
            )
            
            student['last_emotion'] = new_emotion
            student['last_focus'] = new_focus
            student['last_hr'] = new_hr
            student['last_updated'] = datetime.now(timezone.utc).isoformat()
            
            # Emit update
            await sio.emit('update_student', student, room=session_id)
        
        # Compute and emit recommendation
        recommendation = await compute_recommendation(session_id)
        await sio.emit('recommendation', recommendation, room=session_id)
        
        # Wait before next update
        await asyncio.sleep(2)

@api_router.post("/sessions/{session_id}/simulation/start")
async def start_simulation(session_id: str, current_user: dict = Depends(get_current_user)):
    session = await db.sessions.find_one({"id": session_id, "teacher_id": current_user['id']}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    
    if session_id not in simulation_tasks:
        task = asyncio.create_task(run_simulation(session_id))
        simulation_tasks[session_id] = task
        return {"message": "Simulation started"}
    return {"message": "Simulation already running"}

@api_router.post("/sessions/{session_id}/simulation/stop")
async def stop_simulation(session_id: str, current_user: dict = Depends(get_current_user)):
    if session_id in simulation_tasks:
        del simulation_tasks[session_id]
        return {"message": "Simulation stopped"}
    return {"message": "No simulation running"}

@api_router.post("/sessions/{session_id}/seed")
async def seed_students(session_id: str, current_user: dict = Depends(get_current_user)):
    """Create 20 demo students for a session"""
    session = await db.sessions.find_one({"id": session_id, "teacher_id": current_user['id']}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    
    names = [
        "Alex Johnson", "Maria Garcia", "James Smith", "Sophia Chen", "Michael Brown",
        "Emma Wilson", "David Lee", "Olivia Martinez", "Daniel Taylor", "Isabella Anderson",
        "Ryan Thomas", "Ava Jackson", "Kevin White", "Mia Harris", "Jason Martin",
        "Emily Thompson", "Brandon Clark", "Charlotte Rodriguez", "Tyler Lewis", "Amelia Walker"
    ]
    
    for i, name in enumerate(names):
        student = Student(
            session_id=session_id,
            name=name,
            avatar_url=f"https://api.dicebear.com/7.x/avataaars/svg?seed={name.replace(' ', '')}",
            last_emotion=random.choice(['Engaged', 'Neutral', 'Confused']),
            last_focus=random.randint(40, 90),
            last_hr=random.randint(65, 85)
        )
        
        doc = student.model_dump()
        doc['last_updated'] = doc['last_updated'].isoformat()
        await db.students.insert_one(doc)
    
    return {"message": "20 students created"}

# CORS - Add before wrapping with Socket.IO
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include router
app.include_router(api_router)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Wrap with Socket.IO - This must be the last step
socket_app = socketio.ASGIApp(sio, app)
