"use client";

import {useEffect} from 'react';
import {browserAppearance} from '@/lib/preferences/appearance';

export function AppearanceRuntime(){
 useEffect(()=>{browserAppearance();},[]);
 return null;
}
